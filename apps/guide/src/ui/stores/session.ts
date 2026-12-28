import { Array, Data, Option, Predicate } from "effect";

import type { Ids, Progress } from "#api";
import type { Planner } from "#planner/schema";
import type { Delay } from "#ui/lib/client.ts";

import * as Guide from "./guide.ts";

// oxlint-disable-next-line typescript/no-generated-empty-object-type -- Data.TaggedEnum needs `{}` for a variant without fields.
type Empty = Record<never, never>;

export type Planning = Data.TaggedEnum<{
  Idle: Empty;
  Calculating: { readonly requestId: number };
  Ready: Empty;
  Failed: { readonly reason: string };
}>;
export const Planning = Data.taggedEnum<Planning>();

/** What the player is doing with the active run. The run itself lives in the profile. */
export type RunPhase = Data.TaggedEnum<{
  Following: Empty;
  Adapting: {
    readonly inProgress: Planner.InProgress;
    readonly requestId: number;
    readonly runId: Ids.RunId;
  };
  Closing: {
    readonly achieved: readonly string[];
    readonly findings: readonly string[];
    readonly detectedBySteam: readonly string[];
    readonly runId: Ids.RunId;
  };
}>;
export const RunPhase = Data.taggedEnum<RunPhase>();

export type RunAction = Data.TaggedEnum<{
  Start: { readonly guide: Guide.Guide };
  Edit: { readonly edit: Guide.Edit };
  Finish: {
    readonly achieved: readonly string[];
    readonly findings: readonly string[];
  };
  Discard: Empty;
}>;
export const RunAction = Data.taggedEnum<RunAction>();

/** Something the player did to a run, until the live view shows it. */
export interface Intention {
  readonly action: RunAction;
  readonly id: number;
  /** Of the profile that has it: the server said yes. */
  readonly maybeVersion: Option.Option<number>;
  readonly runId: Ids.RunId;
}

export interface ActiveRun {
  readonly runId: Ids.RunId;
  readonly guide: Guide.Guide;
}

export interface Session {
  readonly maybeProgress: Option.Option<Progress.Progress>;
  readonly vetoes: Planner.Vetoes;
  readonly skippedQuestions: readonly string[];
  readonly planning: Planning;
  /** Kept while recalculating or after a failure, so the last guide never disappears. */
  readonly maybePlan: Option.Option<Planner.Plan>;
  readonly lastRequestId: number;
  readonly phase: RunPhase;
  /** In the order they were made, which is the order they are sent in. */
  readonly intentions: readonly Intention[];
  readonly lastIntentionId: number;
  /** What keeps the first intention waiting, while the app keeps sending it. */
  readonly maybeDelay: Option.Option<Delay>;
  /** Of the profile, as the live view last showed it. */
  readonly version: number;
  readonly maybeFailure: Option.Option<string>;
  /** The fact being saved: the profile takes a moment to show it. */
  readonly maybeAnswering: Option.Option<string>;
}

export type VetoKind = keyof Planner.Vetoes;

export type Message = Data.TaggedEnum<{
  ReceivedProgress: {
    readonly progress: Progress.Progress;
    readonly version: number;
  };
  ToggledVeto: { readonly kind: VetoKind; readonly id: string };
  ClearedVetoes: Empty;
  SkippedQuestion: { readonly factId: string };
  AnsweredQuestion: { readonly factId: string; readonly owned: boolean };
  FailedAnswer: { readonly reason: string };
  RequestedPlanAgain: Empty;
  ReceivedPlan: { readonly requestId: number; readonly plan: Planner.Plan };
  FailedPlan: { readonly requestId: number; readonly reason: string };
  StartedRun: { readonly runId: Ids.RunId; readonly run: Planner.Run };
  ToggledGoal: { readonly goalId: string };
  ToggledPiece: { readonly itemId: string };
  ReportedImpossible: { readonly id: string; readonly minute: number };
  OpenedClosing: Empty;
  LeftClosing: Empty;
  ToggledResult: { readonly goalId: string };
  ConfirmedEveryGoal: Empty;
  AddedFinding: { readonly entryId: string };
  RemovedFinding: { readonly entryId: string };
  DetectedAchievements: { readonly entryIds: readonly string[] };
  ConfirmedResult: Empty;
  DiscardedRun: Empty;
  SucceededIntention: { readonly id: number; readonly version: number };
  /** The plan it came with was for a guide that another device has changed. */
  ReplannedIntention: { readonly id: number; readonly edit: Guide.Edit };
  DelayedIntention: { readonly delay: Delay };
  FailedIntention: { readonly id: number; readonly reason: string };
  DismissedFailure: Empty;
}>;
export const Message = Data.taggedEnum<Message>();

export type Command = Data.TaggedEnum<{
  CalculatePlan: {
    readonly requestId: number;
    readonly request: Planner.PlanRequest;
  };
  SendIntention: Intention;
  /** Asks Steam what the player has now, to point it out before confirming. */
  DetectAchievements: Empty;
  MarkEntries: {
    readonly entryIds: readonly string[];
    readonly status: "confirmed" | "denied";
  };
}>;
export const Command = Data.taggedEnum<Command>();

export type Update = readonly [Session, readonly Command[]];

const noVetoes: Planner.Vetoes = { characters: [], items: [], stages: [] };

export const initial: Session = {
  intentions: [],
  lastIntentionId: 0,
  lastRequestId: 0,
  maybeAnswering: Option.none(),
  maybeDelay: Option.none(),
  maybeFailure: Option.none(),
  maybePlan: Option.none(),
  maybeProgress: Option.none(),
  phase: RunPhase.Following(),
  planning: Planning.Idle(),
  skippedQuestions: [],
  version: 0,
  vetoes: noVetoes,
};

const savedRun = (session: Session): Option.Option<ActiveRun> =>
  Option.flatMap(session.maybeProgress, ({ activeRun: saved }) =>
    saved === null
      ? Option.none()
      : Option.map(Guide.decode(saved.guide), (guide) => ({
          guide,
          runId: saved.runId,
        }))
  );

const isConfirmed = ({ maybeVersion }: Intention) =>
  Option.isSome(maybeVersion);

const isEnding = ({ action }: Intention) =>
  Predicate.or(RunAction.$is("Finish"), RunAction.$is("Discard"))(action);

const carryOut = (
  maybeRun: Option.Option<ActiveRun>,
  intention: Intention
): Option.Option<ActiveRun> => {
  const { runId } = intention;
  // Until the server says yes, the player still has the run they are closing.
  const end = () =>
    isConfirmed(intention)
      ? Option.filter(maybeRun, (current) => current.runId !== runId)
      : maybeRun;

  return RunAction.$match(intention.action, {
    Discard: end,
    Edit: ({ edit }) =>
      Option.map(maybeRun, (current) =>
        current.runId === runId
          ? { guide: Guide.apply(current.guide, edit), runId }
          : current
      ),
    Finish: end,
    Start: ({ guide }) => Option.some({ guide, runId }),
  });
};

/** What the live view shows, with everything it does not show yet on top. */
export const activeRun = (session: Session): Option.Option<ActiveRun> =>
  Array.reduce(session.intentions, savedRun(session), carryOut);

/** As the server has it: it only accepts a change to exactly this one. */
export const savedGuide = (
  session: Session,
  runId: Ids.RunId
): Option.Option<Progress.ActiveRun["guide"]> => {
  const confirmed = Array.filter(session.intentions, isConfirmed);

  // Untouched, it goes back unread: another version may have saved more in it.
  return Array.isReadonlyArrayNonEmpty(confirmed)
    ? Option.map(
        Option.filter(
          Array.reduce(confirmed, savedRun(session), carryOut),
          (current) => current.runId === runId
        ),
        ({ guide }) => guide
      )
    : Option.flatMap(session.maybeProgress, ({ activeRun: saved }) =>
        saved?.runId === runId ? Option.some(saved.guide) : Option.none()
      );
};

/** Not sent yet, or the server has not answered. */
export const isPending = (session: Session, id: number): boolean =>
  Array.some(
    session.intentions,
    (intention) => intention.id === id && !isConfirmed(intention)
  );

/** Something the player did that the server may not have. */
export const isSaving = (session: Session): boolean =>
  Option.isSome(session.maybeAnswering) ||
  !Array.every(session.intentions, isConfirmed);

/** A saved run this version cannot read. It can still be discarded. */
export const unreadableRunId = (session: Session): Option.Option<Ids.RunId> =>
  Option.isSome(activeRun(session))
    ? Option.none()
    : Option.flatMap(session.maybeProgress, ({ activeRun: saved }) =>
        Option.map(
          Option.filter(
            Option.fromNullishOr(saved),
            ({ guide, runId }) =>
              Option.isNone(Guide.decode(guide)) &&
              !Array.some(
                session.intentions,
                (intention) =>
                  intention.runId === runId &&
                  isEnding(intention) &&
                  isConfirmed(intention)
              )
          ),
          ({ runId }) => runId
        )
      );

/** How the run on screen is being closed, while the server has not said yes. */
export const pendingEnding = (session: Session): Option.Option<RunAction> => {
  const maybeRunId = Option.orElse(
    Option.map(activeRun(session), ({ runId }) => runId),
    () => unreadableRunId(session)
  );

  return Option.map(
    Array.findFirst(
      session.intentions,
      (intention) =>
        isEnding(intention) &&
        !isConfirmed(intention) &&
        Option.contains(maybeRunId, intention.runId)
    ),
    ({ action }) => action
  );
};

export const planRequest = (
  session: Session,
  progress: Progress.Progress
): Planner.PlanRequest => ({
  dlcs: progress.setup?.dlcs ?? [],
  marks: progress.marks,
  skippedQuestions: session.skippedQuestions,
  vetoes: session.vetoes,
});

/** With a run in progress it still tells the progress and what blocks each goal. */
const recalculate = (session: Session): Update =>
  Option.match(session.maybeProgress, {
    onNone: (): Update => [session, []],
    onSome: (progress): Update => {
      if (progress.setup === null || RunPhase.$is("Adapting")(session.phase)) {
        return [session, []];
      }

      const requestId = session.lastRequestId + 1;

      return [
        {
          ...session,
          lastRequestId: requestId,
          planning: Planning.Calculating({ requestId }),
        },
        [
          Command.CalculatePlan({
            request: planRequest(session, progress),
            requestId,
          }),
        ],
      ];
    },
  });

const sameFacts = (
  before: Progress.Progress,
  after: Progress.Progress
): boolean =>
  before.revision === after.revision &&
  before.activeRun?.runId === after.activeRun?.runId &&
  JSON.stringify(before.setup) === JSON.stringify(after.setup);

const receiveProgress = (
  session: Session,
  { progress, version }: Data.TaggedEnum.Value<Message, "ReceivedProgress">
): Update => {
  if (version < session.version) {
    return [session, []];
  }

  const nothingNew = Option.exists(session.maybeProgress, (before) =>
    sameFacts(before, progress)
  );
  const nextSession: Session = {
    ...session,
    intentions: Array.filter(
      session.intentions,
      ({ maybeVersion }) =>
        !Option.exists(maybeVersion, (confirmed) => confirmed <= version)
    ),
    maybeAnswering: nothingNew ? session.maybeAnswering : Option.none(),
    maybeProgress: Option.some(progress),
    version,
  };

  return nothingNew ? [nextSession, []] : recalculate(nextSession);
};

/** A run that is being closed takes nothing else: it would be lost with it. */
const intend = (
  session: Session,
  { action, runId }: Pick<Intention, "action" | "runId">
): Update => {
  if (Option.isSome(pendingEnding(session))) {
    return [session, []];
  }

  const intention: Intention = {
    action,
    id: session.lastIntentionId + 1,
    maybeVersion: Option.none(),
    runId,
  };

  return [
    {
      ...session,
      intentions: [...session.intentions, intention],
      lastIntentionId: intention.id,
    },
    [Command.SendIntention(intention)],
  ];
};

const editGuide = (
  session: Session,
  makeEdit: (guide: Guide.Guide) => Option.Option<Guide.Edit>
): Update =>
  Option.match(
    Option.flatMap(activeRun(session), ({ guide, runId }) =>
      Option.map(makeEdit(guide), (edit) => ({
        action: RunAction.Edit({ edit }),
        runId,
      }))
    ),
    {
      onNone: (): Update => [session, []],
      onSome: (intention): Update => intend(session, intention),
    }
  );

const changeIntention = (
  session: Session,
  id: number,
  change: (intention: Intention) => Intention
): Session => ({
  ...session,
  intentions: Array.map(session.intentions, (intention) =>
    intention.id === id ? change(intention) : intention
  ),
});

const confirm = (
  session: Session,
  { id, version }: Data.TaggedEnum.Value<Message, "SucceededIntention">
): Update => {
  const wasEnding = Array.some(
    session.intentions,
    (intention) => intention.id === id && isEnding(intention)
  );
  const answered: Session = {
    ...changeIntention(session, id, (intention) => ({
      ...intention,
      maybeVersion: Option.some(version),
    })),
    maybeDelay: Option.none(),
  };
  const nextSession: Session = {
    ...answered,
    intentions: Array.filter(
      answered.intentions,
      (intention) => intention.id !== id || version > session.version
    ),
  };

  // The vetoes were for this run. One from another device keeps the player's.
  return wasEnding && Option.isNone(activeRun(nextSession))
    ? recalculate({ ...nextSession, vetoes: noVetoes })
    : [nextSession, []];
};

/** What was made on top of something refused goes with it. */
const isLostWith =
  (refused: Intention) =>
  (intention: Intention): boolean => {
    if (intention.id === refused.id) {
      return true;
    }

    if (intention.runId !== refused.runId || isConfirmed(intention)) {
      return false;
    }

    return (
      RunAction.$is("Start")(refused.action) ||
      (RunAction.$is("Edit")(refused.action) &&
        RunAction.$is("Edit")(intention.action))
    );
  };

const refuse = (
  session: Session,
  { id, reason }: Data.TaggedEnum.Value<Message, "FailedIntention">
): Session =>
  Option.match(
    Array.findFirst(session.intentions, (intention) => intention.id === id),
    {
      onNone: () => session,
      onSome: (refused): Session => ({
        ...session,
        intentions: Array.filter(
          session.intentions,
          Predicate.not(isLostWith(refused))
        ),
        maybeDelay: Option.none(),
        maybeFailure: Option.some(reason),
      }),
    }
  );

const editClosing = (
  session: Session,
  edit: (
    closing: Data.TaggedEnum.Value<RunPhase, "Closing">
  ) => Partial<Data.TaggedEnum.Args<RunPhase, "Closing">>
): Update =>
  RunPhase.$is("Closing")(session.phase) &&
  Option.isNone(pendingEnding(session))
    ? [
        {
          ...session,
          phase: RunPhase.Closing({ ...session.phase, ...edit(session.phase) }),
        },
        [],
      ]
    : [session, []];

const toggle = (ids: readonly string[], id: string): readonly string[] =>
  ids.includes(id)
    ? Array.filter(ids, (current) => current !== id)
    : [...ids, id];

const reportImpossible = (
  session: Session,
  { id, minute }: { id: string; minute: number }
): Update =>
  Option.match(Option.all([activeRun(session), session.maybeProgress]), {
    onNone: (): Update => [session, []],
    onSome: ([{ guide, runId }, progress]): Update => {
      // The guide does not have yet what is still waiting for its plan.
      const waiting = RunPhase.$is("Adapting")(session.phase)
        ? session.phase.inProgress.impossible
        : [];
      const inProgress = Guide.toInProgress(guide, {
        impossible: [...waiting, id],
        minute,
      });
      const requestId = session.lastRequestId + 1;

      return [
        {
          ...session,
          lastRequestId: requestId,
          phase: RunPhase.Adapting({
            inProgress,
            requestId,
            runId,
          }),
          planning: Planning.Calculating({ requestId }),
        },
        [
          Command.CalculatePlan({
            request: { ...planRequest(session, progress), inProgress },
            requestId,
          }),
        ],
      ];
    },
  });

const receivePlan = (session: Session, plan: Planner.Plan): Update => {
  const readySession: Session = { ...session, planning: Planning.Ready() };

  if (!RunPhase.$is("Adapting")(session.phase)) {
    return [{ ...readySession, maybePlan: Option.some(plan) }, []];
  }

  const { inProgress } = session.phase;

  const [nextSession, saving] = editGuide(
    { ...readySession, phase: RunPhase.Following() },
    () => Option.some(Guide.Edit.Adapt({ inProgress, plan }))
  );
  // This plan only covers the rest of the run, and may have replaced a full one.
  const [recalculated, calculating] = recalculate(nextSession);

  return [recalculated, [...saving, ...calculating]];
};

export const isLatest = (session: Session, requestId: number): boolean =>
  requestId === session.lastRequestId;

const receive = (session: Session, message: Message): Update =>
  Message.$match(message, {
    AddedFinding: ({ entryId }) =>
      editClosing(session, ({ findings }) => ({
        findings: Array.dedupe([...findings, entryId]),
      })),
    AnsweredQuestion: ({ factId, owned }): Update => [
      { ...session, maybeAnswering: Option.some(factId) },
      [
        Command.MarkEntries({
          entryIds: [factId],
          status: owned ? "confirmed" : "denied",
        }),
      ],
    ],
    ClearedVetoes: () => recalculate({ ...session, vetoes: noVetoes }),
    ConfirmedEveryGoal: () =>
      Option.match(activeRun(session), {
        onNone: (): Update => [session, []],
        onSome: ({ guide }): Update =>
          editClosing(session, () => ({ achieved: Guide.goalIds(guide) })),
      }),
    ConfirmedResult: (): Update => {
      if (!RunPhase.$is("Closing")(session.phase)) {
        return [session, []];
      }

      const { achieved, findings, runId } = session.phase;

      return intend(session, {
        action: RunAction.Finish({ achieved, findings }),
        runId,
      });
    },
    DelayedIntention: ({ delay }): Update => [
      { ...session, maybeDelay: Option.some(delay) },
      [],
    ],
    DetectedAchievements: ({ entryIds }) =>
      editClosing(session, () => ({ detectedBySteam: entryIds })),
    DiscardedRun: () =>
      Option.match(
        Option.orElse(
          Option.map(activeRun(session), ({ runId }) => runId),
          () => unreadableRunId(session)
        ),
        {
          onNone: (): Update => [session, []],
          onSome: (runId): Update =>
            intend(session, { action: RunAction.Discard(), runId }),
        }
      ),
    DismissedFailure: (): Update => [
      { ...session, maybeFailure: Option.none() },
      [],
    ],
    FailedAnswer: ({ reason }): Update => [
      {
        ...session,
        maybeAnswering: Option.none(),
        maybeFailure: Option.some(reason),
      },
      [],
    ],
    FailedIntention: (failure): Update => [refuse(session, failure), []],
    FailedPlan: ({ reason, requestId }): Update =>
      isLatest(session, requestId)
        ? [
            {
              ...session,
              phase: RunPhase.$is("Adapting")(session.phase)
                ? RunPhase.Following()
                : session.phase,
              planning: Planning.Failed({ reason }),
            },
            [],
          ]
        : [session, []],
    LeftClosing: (): Update => [
      { ...session, phase: RunPhase.Following() },
      [],
    ],
    OpenedClosing: () =>
      Option.match(activeRun(session), {
        onNone: (): Update => [session, []],
        onSome: ({ runId }): Update => [
          {
            ...session,
            // Decision 18: the player confirms the result, so nothing starts ticked.
            phase: RunPhase.Closing({
              achieved: [],
              detectedBySteam: [],
              findings: [],
              runId,
            }),
          },
          [Command.DetectAchievements()],
        ],
      }),
    ReceivedPlan: ({ plan, requestId }): Update =>
      isLatest(session, requestId) ? receivePlan(session, plan) : [session, []],
    ReceivedProgress: (received) => receiveProgress(session, received),
    RemovedFinding: ({ entryId }) =>
      editClosing(session, ({ findings }) => ({
        findings: Array.filter(findings, (finding) => finding !== entryId),
      })),
    ReportedImpossible: ({ id, minute }) =>
      reportImpossible(session, { id, minute }),
    ReplannedIntention: ({ edit, id }): Update => [
      changeIntention(session, id, (intention) => ({
        ...intention,
        action: RunAction.Edit({ edit }),
      })),
      [],
    ],
    RequestedPlanAgain: () => recalculate(session),
    SkippedQuestion: ({ factId }) =>
      recalculate({
        ...session,
        skippedQuestions: Array.dedupe([...session.skippedQuestions, factId]),
      }),
    StartedRun: ({ run, runId }): Update =>
      Option.isSome(activeRun(session))
        ? [session, []]
        : intend(
            { ...session, phase: RunPhase.Following() },
            { action: RunAction.Start({ guide: Guide.start(run) }), runId }
          ),
    SucceededIntention: (confirmed) => confirm(session, confirmed),
    ToggledGoal: ({ goalId }) =>
      editGuide(session, (guide) => Guide.toggleGoal(guide, goalId)),
    ToggledPiece: ({ itemId }) =>
      editGuide(session, (guide) =>
        Option.some(Guide.togglePiece(guide, itemId))
      ),
    ToggledResult: ({ goalId }) =>
      editClosing(session, ({ achieved }) => ({
        achieved: toggle(achieved, goalId),
      })),
    ToggledVeto: ({ id, kind }) =>
      recalculate({
        ...session,
        vetoes: { ...session.vetoes, [kind]: toggle(session.vetoes[kind], id) },
      }),
  });

/** What was being done to a run ends with it, however it left the screen. */
const leavePhaseOfAnotherRun = (session: Session): Update => {
  const { phase } = session;

  if (
    RunPhase.$is("Following")(phase) ||
    Option.exists(activeRun(session), ({ runId }) => runId === phase.runId)
  ) {
    return [session, []];
  }

  const nextSession: Session = { ...session, phase: RunPhase.Following() };

  // The plan on its way was only for the rest of that run.
  return RunPhase.$is("Adapting")(phase)
    ? recalculate(nextSession)
    : [nextSession, []];
};

export const update = (session: Session, message: Message): Update => {
  const [received, commands] = receive(session, message);
  const [nextSession, more] = leavePhaseOfAnotherRun(received);

  return [nextSession, [...commands, ...more]];
};
