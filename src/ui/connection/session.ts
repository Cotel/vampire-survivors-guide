import { Array, Effect, Option, Schedule, Semaphore, Stream } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

import { Ids } from "#contracts";
import type { Planner, Progress } from "#contracts";
import { GuideApi, observe, remainingOf } from "#domain";
import { makePlannerClient } from "#planner";

import { Guide, Session } from "../state/index.ts";
import { accountAtom, startOverWhenSignedOut } from "./account.ts";
import { catalogAtom } from "./catalog.ts";
import { freshId, resend, runtime } from "./client.ts";
import * as Failure from "./Failure.ts";
import { makeProgram } from "./program.ts";

export const emptyProgress: Progress.Progress = {
  activeRun: null,
  marks: {},
  operations: [],
  revision: 0,
  setup: null,
};

export const sessionAtom = makeProgram({
  initial: Session.initial,
  run: () => sessionCommandAtom,
  update: Session.update,
});

// ---------------------------------------------------------------------------
// Live progress
// ---------------------------------------------------------------------------

export type Connection = "Connecting" | "Live" | "Lost";

const readingAtom = Atom.keepAlive(Atom.make<Connection>("Connecting"));

const isOnlineAtom = Atom.make((get) => {
  const refresh = () => {
    get.setSelf(navigator.onLine);
  };
  window.addEventListener("online", refresh);
  window.addEventListener("offline", refresh);
  get.addFinalizer(() => {
    window.removeEventListener("online", refresh);
    window.removeEventListener("offline", refresh);
  });

  return navigator.onLine;
});

export const connectionAtom = Atom.make((get): Connection =>
  get(isOnlineAtom) ? get(readingAtom) : "Lost"
);

/** The only live read of the app: every component reads `sessionAtom` instead. */
export const liveProgressAtom = Atom.keepAlive(
  runtime.atom(
    Effect.fnUntraced(function* (get: Atom.AtomContext) {
      const client = yield* GuideApi.Client;
      const maybeProfileId = yield* get.result(accountAtom);

      if (Option.isNone(maybeProfileId)) {
        return;
      }

      yield* client.Progress.watch(maybeProfileId.value).pipe(
        Stream.runForEach(({ state }) =>
          Effect.sync(() => {
            get.set(readingAtom, "Live");
            get.set(
              sessionAtom,
              Session.Message.ReceivedProgress({
                progress: state ?? emptyProgress,
              })
            );
          })
        ),
        startOverWhenSignedOut,
        Effect.tapError(() =>
          Effect.sync(() => {
            get.set(readingAtom, "Lost");
          })
        ),
        Effect.retry(Schedule.spaced("5 seconds"))
      );
    })
  )
);

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

const plannerAtom = Atom.keepAlive(
  runtime.atom(
    Effect.fnUntraced(function* (get: Atom.AtomContext) {
      const catalog = yield* get.result(catalogAtom);
      const listen = (response: Planner.WorkerResponse) => {
        const message =
          response.type === "planned"
            ? Session.Message.ReceivedPlan(response)
            : Session.Message.FailedPlan({
                reason: Failure.planning,
                requestId:
                  response.requestId ?? get.once(sessionAtom).lastRequestId,
              });
        get.set(sessionAtom, message);
      };

      const planner = yield* makePlannerClient({ catalog, listener: listen });

      return planner;
    })
  )
);

/** One at a time and in order: an older guide must never replace a newer one. */
const runActions = Semaphore.makeUnsafe(1);

const findProfileId = Effect.fnUntraced(function* (get: Atom.FnContext) {
  const maybeProfileId = yield* get.result(accountAtom);

  return yield* Effect.fromOption(maybeProfileId);
});

/** A stopped worker never answers again, so a failure replaces it before trying once more. */
const submitPlan = (
  registry: AtomRegistry.AtomRegistry,
  {
    request,
    requestId,
  }: {
    readonly request: Planner.PlanRequest;
    readonly requestId: number;
  }
) =>
  Effect.gen(function* () {
    const planner = yield* AtomRegistry.getResult(registry, plannerAtom, {
      suspendOnWaiting: true,
    });
    yield* planner.plan(requestId, request);
  }).pipe(
    Effect.tapError(() =>
      Effect.sync(() => {
        registry.refresh(plannerAtom);
      })
    ),
    Effect.retry({ times: 1 })
  );

const sessionCommandAtom: Atom.Writable<unknown, Session.Command> =
  Atom.keepAlive(
    runtime.fn<Session.Command>()(
      Effect.fnUntraced(function* (command, get) {
        const client = yield* GuideApi.Client;
        const profileId = yield* findProfileId(get);
        const commandId = yield* freshId;
        // `get.set` does nothing once a newer command starts: its answer would be lost.
        const { registry } = get;
        const dispatch = (message: Session.Message) =>
          Effect.sync(() => {
            registry.set(sessionAtom, message);
          });
        const settle =
          ({
            action,
            runId,
          }: {
            readonly action: Session.RunAction;
            readonly runId: Ids.RunId;
          }) =>
          <Success, Error extends Failure.Tagged, Requirements>(
            effect: Effect.Effect<Success, Error, Requirements>
          ) =>
            effect.pipe(
              resend,
              runActions.withPermits(1),
              startOverWhenSignedOut,
              Effect.matchEffect({
                onFailure: (error) =>
                  dispatch(
                    Session.Message.FailedRunAction({
                      action,
                      reason: Failure.textOf(error),
                      runId,
                    })
                  ),
                onSuccess: () =>
                  dispatch(
                    Session.Message.SucceededRunAction({ action, runId })
                  ),
              })
            );

        yield* Session.Command.$match(command, {
          CalculatePlan: ({ request, requestId }) =>
            Effect.gen(function* () {
              const catalog = yield* get.result(catalogAtom);
              const { maybeProgress } = get(sessionAtom);
              const counters = Option.getOrUndefined(maybeProgress)?.counters;
              yield* submitPlan(registry, {
                request: {
                  ...request,
                  remaining: remainingOf(counters, catalog),
                },
                requestId,
              });
            }).pipe(
              Effect.catch(() =>
                dispatch(
                  Session.Message.FailedPlan({
                    reason: Failure.planning,
                    requestId,
                  })
                )
              )
            ),
          DetectAchievements: () =>
            Effect.gen(function* () {
              const catalog = yield* get.result(catalogAtom);
              const achievements = yield* client.SteamAchievements({
                profileId,
              });
              const { present } = observe(
                { achievements, source: "steam" },
                catalog.bindings
              );
              yield* dispatch(
                Session.Message.DetectedAchievements({ entryIds: present })
              );
              // It only helps to fill in the result: without it nothing is lost.
            }).pipe(startOverWhenSignedOut, Effect.ignore),
          DiscardRun: ({ runId }) =>
            client
              .DiscardRun({ profileId, runId }, { commandId })
              .pipe(settle({ action: "Discard", runId })),
          FinishRun: ({ achieved, findings, runId }) =>
            client
              .FinishRun(
                { achieved, findings, profileId, runId },
                { commandId }
              )
              .pipe(settle({ action: "Finish", runId })),
          MarkEntries: ({ entryIds, status }) =>
            client
              .MarkEntries(
                {
                  marks: Array.map(entryIds, (entryId) => ({
                    entryId,
                    status,
                  })),
                  profileId,
                },
                { commandId }
              )
              .pipe(
                resend,
                startOverWhenSignedOut,
                Effect.catch((error) =>
                  dispatch(
                    Session.Message.FailedAnswer({
                      reason: Failure.textOf(error),
                    })
                  )
                )
              ),
          SaveGuide: ({ guide, runId }) =>
            client
              .AdaptRun(
                { guide, objectives: Guide.goalIds(guide), profileId, runId },
                { commandId, consistency: "strong" }
              )
              .pipe(settle({ action: "Save", runId })),
          StartRun: ({ guide, runId }) =>
            client
              .StartRun(
                { guide, objectives: Guide.goalIds(guide), profileId, runId },
                { commandId, consistency: "strong" }
              )
              .pipe(settle({ action: "Start", runId })),
        });
      }),
      { concurrent: true }
    )
  );

export const startRunAtom = runtime.fn<Planner.Run>()(
  Effect.fnUntraced(function* (run, get) {
    const id = yield* freshId;
    const runId = Ids.RunId.make(id);
    get.set(sessionAtom, Session.Message.StartedRun({ run, runId }));
  })
);
