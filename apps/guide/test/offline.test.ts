import * as Domain from "@alchemy.run/domain";
import { assert, describe, it } from "@effect/vitest";
import {
  Array,
  Effect,
  Layer,
  Option,
  Queue,
  Ref,
  Schema,
  Stream,
} from "effect";
import { SecureRandom } from "effect/crypto";
import { RpcClientError } from "effect/rpc";
import { TestClock } from "effect/testing";

import {
  AchievementSource,
  CurrentActor,
  Guide as GuideModel,
  GuideApi,
  GuideHandlers,
  Ids,
  Session as SignedIn,
  sessionClient,
} from "#domain";
import type { Planner } from "#planner/schema";
import type * as Failure from "#ui/lib/failure.ts";
import { makeDelivery } from "#ui/stores/delivery.ts";
import * as Guide from "#ui/stores/guide.ts";
import { emptyProgress } from "#ui/stores/live-progress.ts";
import * as Session from "#ui/stores/session.ts";

const { Message } = Session;
const profileId = Ids.ProfileId.make("76561190000000001");

/** The real server, except for who is signed in. */
const Server = GuideApi.layerClientInProcess.pipe(
  Layer.provide([
    sessionClient(""),
    Layer.succeed(SignedIn, (effect) =>
      Effect.provideService(effect, CurrentActor, { profileId })
    ),
    GuideModel.layer(GuideHandlers).pipe(
      Layer.provide([
        Domain.InMemory,
        Layer.succeed(AchievementSource, {
          read: () => Effect.succeed({ achieved: [], tracked: [] }),
        }),
      ])
    ),
  ])
);

const slots = [0, 1, 2, 3, 4];
const weaponOf = (index: number) => `weapon:number-${index}`;

/** Each run has its own goals, to notice when they end up in another. */
const goalOf = (runId: string, index: number) =>
  `achievement:${runId}-${index}`;

const isOf = (runId: string, goals: readonly string[]) =>
  Array.every(goals, (id) => id.includes(`:${runId}-`));

/** The first three weapons that can be had, and the goal of each. */
const runWithout = (
  runId: string,
  impossible: readonly string[]
): Planner.Run => {
  const chosen = Array.take(
    Array.filter(slots, (index) => !impossible.includes(weaponOf(index))),
    3
  );

  return {
    arcanas: [],
    character: `character:${runId}`,
    exitMinute: 30,
    extras: [],
    goals: Array.map(chosen, (index) => ({
      after: [],
      id: goalOf(runId, index),
      minute: null,
    })),
    kind: "complete",
    modes: [],
    openEnded: false,
    opens: [],
    passives: [],
    stage: "stage:mad-forest",
    weapons: Array.map(chosen, (index) => ({
      fromFloor: false,
      goals: [goalOf(runId, index)],
      id: weaponOf(index),
      role: "required",
    })),
  };
};

const count = { done: 0, total: 0 };

const planFor = (maybeInProgress?: Planner.InProgress): Planner.Plan => {
  const run = maybeInProgress
    ? runWithout(
        maybeInProgress.character.replace("character:", ""),
        maybeInProgress.impossible
      )
    : null;
  const planned = Array.map(run?.goals ?? [], ({ id }) => id);

  return {
    afterMenu: null,
    alternatives: [],
    blockers: [],
    catalogVersion: "test",
    excluded: [],
    menu: [],
    next: "run",
    postponed: Array.difference(maybeInProgress?.planned ?? [], [
      ...planned,
      ...(maybeInProgress?.achieved ?? []),
    ]),
    progress: {
      achievement: count,
      certified: true,
      collection: count,
      secret: count,
      unique: count,
      unlock: count,
    },
    proven: true,
    question: null,
    run,
  };
};

const goalAt = ({ guide }: Session.ActiveRun, index: number) =>
  guide.run.goals[index]?.id ?? "";

const lostConnection = new RpcClientError.RpcClientError({
  reason: new RpcClientError.RpcClientDefect({
    cause: "cut",
    message: "cut",
  }),
});

type Network = "answerBroken" | "answerLost" | "broken" | "cut" | "up";

const Step = Schema.Struct({
  act: Schema.Literals([
    "adapt",
    "answerBroken",
    "answered",
    "answerLost",
    "broken",
    "closeAll",
    "confirm",
    "cut",
    "discard",
    "leaveClosing",
    "look",
    "phoneAdapt",
    "phoneDiscard",
    "phoneFinish",
    "phonePiece",
    "phoneStart",
    "phoneTick",
    "piece",
    "send",
    "settled",
    "start",
    "tick",
    "up",
    "wait",
  ]),
  index: Schema.Literals([0, 1, 2]),
});
type Step = typeof Step.Type;

/** One page and one phone on the same profile, driven step by step. */
const play = Effect.fnUntraced(function* (steps: readonly Step[]) {
  const phone = yield* GuideApi.Client;
  const scope = yield* Effect.scope;
  const network = yield* Ref.make<Network>("up");
  const outbox = yield* Queue.unbounded<Session.Intention>();
  const screen = { session: Session.initial };
  const told = Array.empty<string>();
  const problems = Array.empty<string>();
  /** By intention, the version of the profile that has it. */
  const accepted = new Map<number, number>();
  const closedByPage = new Set<string>();
  const refusedStarts = new Set<string>();
  /** What the page left in each run, by goal or weapon. */
  const ofPage = new Map<string, boolean>();
  /** What the phone left in each run, by goal or weapon. */
  const ofPhone = new Map<string, boolean>();
  let started = 0;

  /** Failing here would only stop the fiber that is sending. */
  const expectThat = (isTrue: boolean, otherwise: string) => {
    if (!isTrue) {
      problems.push(otherwise);
    }
  };

  /** What must be true whatever has just happened. */
  const watchOver = (before: Session.Session, message: Session.Message) => {
    const { session } = screen;
    const maybeRun = Session.activeRun(session);
    const maybeRefused = Message.$is("FailedIntention")(message)
      ? Array.findFirst(before.intentions, ({ id }) => id === message.id)
      : Option.none();

    for (const { id, runId } of before.intentions) {
      const isGone = !Array.some(
        session.intentions,
        (intention) => intention.id === id
      );

      expectThat(
        !isGone ||
          (accepted.get(id) ?? Infinity) <= session.version ||
          Option.exists(maybeRefused, (refused) => refused.runId === runId),
        "something the player did went away without a word"
      );
    }

    if (Option.isSome(maybeRefused)) {
      const { action, runId } = maybeRefused.value;

      expectThat(
        !refusedStarts.has(runId),
        "the reason of a refused start was covered by another"
      );

      if (Session.RunAction.$is("Start")(action)) {
        refusedStarts.add(runId);
      }
    }

    if (Option.isNone(maybeRun)) {
      const seen = Option.getOrUndefined(session.maybeProgress)?.activeRun;

      expectThat(
        !seen || closedByPage.has(seen.runId),
        "a run that nobody closed is hidden"
      );
    }

    const { phase } = session;
    expectThat(
      Session.RunPhase.$is("Following")(phase) ||
        Option.exists(maybeRun, ({ runId }) => runId === phase.runId),
      "what is being done to a run stayed over another"
    );
  };

  const dispatch = (message: Session.Message): Effect.Effect<void> =>
    Effect.gen(function* () {
      const before = screen.session;
      const [session, commands] = Session.update(before, message);
      screen.session = session;

      watchOver(before, message);

      yield* Effect.forEach(commands, (command) =>
        Session.Command.$match(command, {
          CalculatePlan: ({ request, requestId }) =>
            dispatch(
              Message.ReceivedPlan({
                plan: planFor(request.inProgress),
                requestId,
              })
            ).pipe(Effect.delay("200 millis"), Effect.forkIn(scope)),
          DetectAchievements: () => Effect.void,
          MarkEntries: () => Effect.void,
          SendIntention: (intention) => Queue.offer(outbox, intention),
        })
      );
    });

  const through = <Success, Error, Requirements>(
    send: Effect.Effect<Success, Error, Requirements>
  ) =>
    Effect.gen(function* () {
      const state = yield* Ref.get(network);

      if (state === "cut") {
        return yield* lostConnection;
      }

      if (state === "broken") {
        return yield* Effect.die("broken");
      }

      const answer = yield* send;

      if (state === "answerBroken") {
        return yield* Effect.die("broken");
      }

      return yield* state === "answerLost"
        ? lostConnection
        : Effect.succeed(answer);
    });

  const deliver = makeDelivery({
    client: {
      AdaptRun: (input, options) => {
        expectThat(
          isOf(
            input.runId,
            Option.getOrThrow(Guide.decode(input.guide)).achieved
          ),
          "what was done in a run ended up in another"
        );

        return through(phone.AdaptRun(input, options));
      },
      DiscardRun: (input, options) => through(phone.DiscardRun(input, options)),
      FinishRun: (input, options) => {
        expectThat(
          isOf(input.runId, input.achieved),
          "the result of a run ended up in another"
        );

        return through(phone.FinishRun(input, options));
      },
      StartRun: (input, options) => through(phone.StartRun(input, options)),
    },
    onDelay: (delay) => dispatch(Message.DelayedIntention({ delay })),
    onReplan: (replanned) => dispatch(Message.ReplannedIntention(replanned)),
    plan: (inProgress) => Effect.succeed(planFor(inProgress)),
    profileId,
    readSession: Effect.sync(() => screen.session),
  });

  yield* Queue.take(outbox).pipe(
    Effect.flatMap((intention) =>
      deliver(intention).pipe(
        Effect.matchEffect({
          onFailure: ({ _tag }) => {
            told.push(_tag);

            return dispatch(
              Message.FailedIntention({ id: intention.id, reason: _tag })
            );
          },
          onSuccess: (version) => {
            accepted.set(intention.id, version);

            if (
              Session.RunAction.$is("Finish")(intention.action) ||
              Session.RunAction.$is("Discard")(intention.action)
            ) {
              closedByPage.add(intention.runId);
            }

            return dispatch(
              Message.SucceededIntention({ id: intention.id, version })
            );
          },
        }),
        Effect.when(
          Effect.sync(() => Session.isPending(screen.session, intention.id))
        )
      )
    ),
    Effect.forever,
    Effect.forkScoped
  );

  const read = phone.Progress.watch(profileId).pipe(
    Stream.runHead,
    Effect.map(Option.getOrThrow),
    Effect.map(({ position, state }) => ({
      progress: state ?? emptyProgress,
      version: position?.seq ?? 0,
    }))
  );
  /** Views on their way to the page. They arrive late, but in order. */
  const inbox = yield* Queue.unbounded<Effect.Success<typeof read>>();
  const look = Effect.gen(function* () {
    const maybeLate = yield* Queue.poll(inbox);
    const received = Option.isSome(maybeLate) ? maybeLate.value : yield* read;
    yield* dispatch(Message.ReceivedProgress(received));
  });
  const savedRun = Effect.map(read, ({ progress: { activeRun } }) =>
    Option.flatMap(Option.fromNullishOr(activeRun), ({ guide, runId }) =>
      Option.map(Guide.decode(guide), (decoded) => ({ guide: decoded, runId }))
    )
  );

  const onSavedRun = (
    act: (run: Session.ActiveRun) => Effect.Effect<unknown, Failure.Tagged>
  ) =>
    Effect.flatMap(
      savedRun,
      Option.match({ onNone: () => Effect.void, onSome: act })
      // The page may have got there first.
    ).pipe(Effect.ignore);

  const phoneEdit = (
    makeEdit: (run: Session.ActiveRun) => Option.Option<Guide.Edit>
  ) =>
    onSavedRun((run) =>
      Option.match(makeEdit(run), {
        onNone: () => Effect.void,
        onSome: (edit) => {
          const guide = Guide.apply(run.guide, edit);

          return phone
            .AdaptRun(
              {
                guide,
                objectives: Guide.goalIds(guide),
                profileId,
                replaces: run.guide,
                runId: run.runId,
              },
              { consistency: "strong" }
            )
            .pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (Guide.Edit.$is("SetGoal")(edit)) {
                    ofPhone.set(
                      `${run.runId} ${edit.goal.id}`,
                      edit.isAchieved
                    );
                  }

                  if (Guide.Edit.$is("SetPiece")(edit)) {
                    ofPhone.set(`${run.runId} ${edit.itemId}`, edit.isHeld);
                  }
                })
              )
            );
        },
      })
    );

  const freshRunId = () => {
    started += 1;

    return Ids.RunId.make(`run-${started}`);
  };

  const withScreenRun = (
    makeMessage: (run: Session.ActiveRun) => Session.Message
  ) =>
    Effect.suspend(() =>
      Option.match(Session.activeRun(screen.session), {
        onNone: () => Effect.void,
        onSome: (run) => dispatch(makeMessage(run)),
      })
    );

  /** From then on, the last one to change it wins. */
  const touch = (
    makeMessage: (id: string) => Session.Message,
    findId: (run: Session.ActiveRun) => string
  ) =>
    withScreenRun((run) => makeMessage(findId(run))).pipe(
      Effect.andThen(
        Effect.sync(() => {
          for (const run of Option.toArray(Session.activeRun(screen.session))) {
            const id = findId(run);
            ofPage.set(
              `${run.runId} ${id}`,
              [...run.guide.achieved, ...run.guide.held].includes(id)
            );
          }
        })
      )
    );

  /** The clock moves, and the server gets its turn. At most two minutes. */
  const waitUntil = Effect.fnUntraced(function* (isDone: () => boolean) {
    for (let round = 0; round < 60 && !isDone(); round += 1) {
      yield* TestClock.adjust("2 seconds");
    }
  });

  /** The view arrives a little after the answers. */
  const settle = Effect.gen(function* () {
    for (let round = 0; round < 10; round += 1) {
      yield* waitUntil(() => !Session.isSaving(screen.session));
      yield* TestClock.adjust("2 seconds");
      yield* look;

      if (Array.isReadonlyArrayEmpty(screen.session.intentions)) {
        break;
      }
    }
  });

  const actions: Record<
    Step["act"],
    (index: number) => Effect.Effect<unknown>
  > = {
    adapt: (index) =>
      withScreenRun(({ guide }) =>
        Message.ReportedImpossible({
          id: guide.run.weapons[index]?.id ?? weaponOf(index),
          minute: 5,
        })
      ),
    answerBroken: () => Ref.set(network, "answerBroken"),
    answered: () => waitUntil(() => !Session.isSaving(screen.session)),
    answerLost: () => Ref.set(network, "answerLost"),
    broken: () => Ref.set(network, "broken"),
    closeAll: () =>
      dispatch(Message.OpenedClosing()).pipe(
        Effect.andThen(dispatch(Message.ConfirmedEveryGoal()))
      ),
    confirm: () => dispatch(Message.ConfirmedResult()),
    cut: () => Ref.set(network, "cut"),
    discard: () => dispatch(Message.DiscardedRun()),
    leaveClosing: () => dispatch(Message.LeftClosing()),
    look: () => Effect.orDie(look),
    phoneAdapt: (index) =>
      phoneEdit(({ guide }) => {
        const impossibleId = guide.run.weapons[index]?.id ?? weaponOf(index);
        const inProgress = Guide.toInProgress(guide, {
          impossibleId,
          minute: 5,
        });

        return Option.some(
          Guide.Edit.Adapt({
            impossibleId,
            inProgress,
            plan: planFor(inProgress),
          })
        );
      }),
    phoneDiscard: () =>
      onSavedRun(({ runId }) =>
        phone.DiscardRun({ profileId, runId }, { consistency: "strong" })
      ),
    phoneFinish: () =>
      onSavedRun(({ guide, runId }) =>
        phone.FinishRun(
          {
            achieved: guide.achieved,
            findings: [],
            profileId,
            runId,
          },
          { consistency: "strong" }
        )
      ),
    phonePiece: (index) =>
      phoneEdit(({ guide }) =>
        Option.some(Guide.togglePiece(guide, weaponOf(index)))
      ),
    phoneStart: () => {
      const runId = freshRunId();
      const guide = Guide.start(runWithout(runId, []));

      return Effect.ignore(
        phone.StartRun(
          { guide, objectives: Guide.goalIds(guide), profileId, runId },
          { consistency: "strong" }
        )
      );
    },
    phoneTick: (index) =>
      phoneEdit((run) => Guide.toggleGoal(run.guide, goalAt(run, index))),
    piece: (index) =>
      touch(
        (itemId) => Message.ToggledPiece({ itemId }),
        () => weaponOf(index)
      ),
    send: () =>
      Effect.orDie(Effect.flatMap(read, (view) => Queue.offer(inbox, view))),
    settled: () => Effect.orDie(settle),
    start: () => {
      const runId = freshRunId();

      return dispatch(
        Message.StartedRun({ run: runWithout(runId, []), runId })
      );
    },
    tick: (index) =>
      touch(
        (goalId) => Message.ToggledGoal({ goalId }),
        (run) => goalAt(run, index)
      ),
    up: () => Ref.set(network, "up"),
    wait: () => TestClock.adjust("1 second"),
  };

  yield* look;
  yield* Effect.forEach(steps, ({ act, index }) => actions[act](index));
  yield* Ref.set(network, "up");

  yield* Queue.clear(inbox);

  yield* settle;

  return {
    problems,
    changes: [
      ...Array.filter([...ofPhone], ([key]) => !ofPage.has(key)),
      ...Array.filter([...ofPage], ([key]) => !ofPhone.has(key)),
    ],
    saved: yield* savedRun,
    session: screen.session,
    told,
  };
});

const check = Effect.fnUntraced(function* (steps: readonly Step[]) {
  const { changes, problems, saved, session, told } = yield* play(steps);
  const acts = Array.map(steps, ({ act }) => act);

  assert.isEmpty(problems, problems[0]);
  assert.isEmpty(session.intentions, "something is still being saved");
  assert.deepStrictEqual(Session.activeRun(session), saved);

  if (!Array.some(acts, (act) => act.startsWith("phone"))) {
    assert.isEmpty(told, "alone, nothing is refused");
  }

  if (Option.isSome(saved)) {
    const { guide, runId } = saved.value;
    const possible = Array.map(guide.run.weapons, ({ id }) => id);

    assert.isEmpty(Array.intersection(guide.impossible, possible));
    assert.isEmpty(Array.intersection(guide.postponed, Guide.goalIds(guide)));

    for (const [key, isPresent] of changes) {
      const [ofRun, id = ""] = key.split(" ");

      if (ofRun === runId) {
        assert.strictEqual(
          [...guide.achieved, ...guide.held].includes(id),
          isPresent,
          `the change to ${id} was lost`
        );
      }
    }
  }
});

const isolated = (steps: readonly Step[]) =>
  check(steps).pipe(
    Effect.scoped,
    Effect.provide(
      Layer.fresh(Layer.merge(Server, SecureRandom.layerWebCrypto))
    )
  );

const sequences = (acts: readonly Step["act"][]) =>
  Array.map(acts, (act, position): Step => ({
    act,
    index: position % 2 === 0 ? 0 : 1,
  }));

const pageEndings: readonly (readonly Step["act"][])[] = [
  [],
  ["discard"],
  ["closeAll", "confirm"],
];
const pageChanges: readonly (readonly Step["act"][])[] = [
  [],
  ["tick"],
  ["tick", "adapt", "wait", "piece"],
];
const phoneChanges: readonly (readonly Step["act"][])[] = [
  [],
  ["phoneTick"],
  ["phoneAdapt"],
  ["phoneDiscard"],
  ["phoneFinish", "phoneStart"],
  ["phoneDiscard", "phoneStart", "phoneTick"],
  ["phoneStart"],
];

const openings: readonly (readonly Step["act"][])[] = [
  ["start", "settled", "cut"],
  ["cut", "start"],
];

/** What the page sees before the server answers, and what the player does then. */
const outcomes: readonly (readonly Step["act"][])[] = [
  ["up", "answered"],
  ["look", "phoneTick", "up", "answered"],
  ["look", "start", "tick", "up", "answered"],
  ["send", "up", "answered", "look"],
];

const combine = (
  ...parts: readonly (readonly (readonly Step["act"][])[])[]
): readonly (readonly Step["act"][])[] =>
  Array.reduce(
    parts,
    [[]] as readonly (readonly Step["act"][])[],
    (combined, options) =>
      Array.flatMap(combined, (acts) =>
        Array.map(options, (option) => [...acts, ...option])
      )
  );

/** Every way of starting, changing and closing a run, with every rival. */
const combinations = Array.map(
  [
    ...combine(openings, pageChanges, pageEndings, phoneChanges, outcomes),
    ...combine(
      [
        ["start", "settled", "answerLost"],
        ["start", "settled", "broken"],
        ["start", "settled", "answerBroken"],
        ["broken", "start"],
        ["answerBroken", "start"],
      ],
      pageChanges,
      pageEndings,
      [[], ["phoneTick"]],
      [
        ["wait", "up", "answered"],
        ["answered", "up", "answered"],
      ]
    ),
  ],
  sequences
);

describe("jugar sin conexión", () => {
  it.effect(
    "cada combinación de empezar, cambiar y cerrar acaba igual en los dos dispositivos",
    () =>
      Effect.forEach(combinations, (steps) =>
        isolated(steps).pipe(
          Effect.catchCause((cause) =>
            Effect.die(
              new Error(
                Array.join(
                  Array.map(steps, ({ act }) => act),
                  " "
                ),
                { cause }
              )
            )
          )
        )
      ),
    120_000
  );

  it.effect.prop(
    "ningún orden de pasos pierde nada en silencio ni mezcla dos runs",
    { steps: Schema.Array(Step).check(Schema.isMaxLength(30)) },
    ({ steps }) => isolated(steps),
    { arbitrary: { runs: 200 }, timeout: 120_000 }
  );
});
