import { Array, Data, Option } from "effect";

import type { Ids, Progress } from "#api";
import type { Planner } from "#planner/schema";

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
  Adapting: { readonly requestId: number; readonly impossibleId: string };
  Closing: {
    readonly achieved: readonly string[];
    readonly findings: readonly string[];
    readonly detectedBySteam: readonly string[];
  };
}>;
export const RunPhase = Data.taggedEnum<RunPhase>();

/** Sent, and the server has not said yet that it has it. */
export interface PendingEdit {
  readonly edit: Guide.Edit;
  readonly editId: number;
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
  /** Until the server has it, the run only exists here. */
  readonly maybeStarting: Option.Option<ActiveRun>;
  readonly pendingEdits: readonly PendingEdit[];
  readonly lastEditId: number;
  /** The server does not answer, and the app keeps sending. */
  readonly isUnanswered: boolean;
  /** Of the profile. An answer and the live read can arrive in any order. */
  readonly version: number;
  readonly maybeFailure: Option.Option<string>;
  /** Sent, and the server has not answered yet. */
  readonly maybeEnding: Option.Option<Ending>;
  /** The fact being saved: the profile takes a moment to show it. */
  readonly maybeAnswering: Option.Option<string>;
}

export type Ending = "Finish" | "Discard";
export type VetoKind = keyof Planner.Vetoes;
export type RunAction = "Start" | "Save" | Ending;

/** What the server had when it answered. */
interface Saved {
  readonly runId: Ids.RunId;
  readonly version: number;
}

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
  SucceededStart: Saved;
  SucceededEdit: Saved & {
    readonly editId: number;
    readonly guide: Guide.Guide;
  };
  SucceededEnding: Saved;
  DelayedRunAction: Empty;
  FailedRunAction: {
    readonly action: RunAction;
    readonly runId: Ids.RunId;
    readonly reason: string;
  };
  DismissedFailure: Empty;
}>;
export const Message = Data.taggedEnum<Message>();

export type Command = Data.TaggedEnum<{
  CalculatePlan: {
    readonly requestId: number;
    readonly request: Planner.PlanRequest;
  };
  StartRun: { readonly runId: Ids.RunId; readonly guide: Guide.Guide };
  SaveEdit: PendingEdit;
  FinishRun: {
    readonly runId: Ids.RunId;
    readonly achieved: readonly string[];
    readonly findings: readonly string[];
  };
  DiscardRun: { readonly runId: Ids.RunId };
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
  isUnanswered: false,
  lastEditId: 0,
  lastRequestId: 0,
  maybeAnswering: Option.none(),
  maybeEnding: Option.none(),
  maybeFailure: Option.none(),
  maybePlan: Option.none(),
  maybeProgress: Option.none(),
  maybeStarting: Option.none(),
  pendingEdits: [],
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

/** What the server has, with everything it has not confirmed yet on top. */
export const activeRun = (session: Session): Option.Option<ActiveRun> =>
  Option.map(
    Option.orElse(session.maybeStarting, () => savedRun(session)),
    ({ guide, runId }) => ({
      guide: Array.reduce(
        Array.filter(
          session.pendingEdits,
          (pending) => pending.runId === runId
        ),
        guide,
        (current, { edit }) => Guide.apply(current, edit)
      ),
      runId,
    })
  );

/** As the server has it, unread: it only accepts a change to exactly this one. */
export const savedGuide = (
  { maybeProgress }: Session,
  runId: Ids.RunId
): Option.Option<Progress.ActiveRun["guide"]> =>
  Option.flatMap(maybeProgress, ({ activeRun: saved }) =>
    saved?.runId === runId ? Option.some(saved.guide) : Option.none()
  );

export const isPendingEdit = (session: Session, editId: number): boolean =>
  Array.some(session.pendingEdits, (pending) => pending.editId === editId);

/** Something the player did that the server may not have. */
export const isSaving = (session: Session): boolean =>
  Option.isSome(session.maybeAnswering) ||
  Option.isSome(session.maybeEnding) ||
  Option.isSome(session.maybeStarting) ||
  Array.isReadonlyArrayNonEmpty(session.pendingEdits);

/** A saved run this version cannot read. It can still be discarded. */
export const unreadableRunId = (session: Session): Option.Option<Ids.RunId> =>
  Option.isSome(activeRun(session))
    ? Option.none()
    : Option.flatMap(session.maybeProgress, ({ activeRun: saved }) =>
        Option.map(Option.fromNullishOr(saved), ({ runId }) => runId)
      );

const planRequest = (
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
    maybeAnswering: nothingNew ? session.maybeAnswering : Option.none(),
    maybeProgress: Option.some(progress),
    version,
  };
  const maybeNextRunId = Option.map(
    activeRun(nextSession),
    ({ runId }) => runId
  );
  const runChanged = Option.exists(
    activeRun(session),
    ({ runId }) => !Option.contains(maybeNextRunId, runId)
  );
  const settledSession: Session = runChanged
    ? { ...nextSession, phase: RunPhase.Following() }
    : nextSession;

  return nothingNew ? [settledSession, []] : recalculate(settledSession);
};

/** An answer to an old resend says nothing about the run the profile has now. */
const receiveRun = (
  session: Session,
  {
    activeRun: saved,
    version,
  }: Pick<Progress.Progress, "activeRun"> & { readonly version: number }
): Session =>
  version < session.version
    ? session
    : {
        ...session,
        maybeProgress: Option.map(session.maybeProgress, (progress) => ({
          ...progress,
          activeRun: saved,
        })),
        version,
      };

const receiveGuide = (
  session: Session,
  { guide, runId, version }: Saved & { readonly guide: Guide.Guide }
): Session =>
  receiveRun(session, {
    activeRun: {
      guide,
      objectives: Guide.goalIds(guide),
      runId,
      startedAt: "",
    },
    version,
  });

const addEdit = (
  session: Session,
  { edit, runId }: Pick<PendingEdit, "edit" | "runId">
): Update => {
  const editId = session.lastEditId + 1;
  const pending: PendingEdit = { edit, editId, runId };

  return [
    {
      ...session,
      lastEditId: editId,
      pendingEdits: [...session.pendingEdits, pending],
    },
    [Command.SaveEdit(pending)],
  ];
};

const editGuide = (
  session: Session,
  makeEdit: (guide: Guide.Guide) => Option.Option<Guide.Edit>
): Update =>
  Option.match(
    Option.flatMap(activeRun(session), ({ guide, runId }) =>
      Option.map(makeEdit(guide), (edit) => ({ edit, runId }))
    ),
    {
      onNone: (): Update => [session, []],
      onSome: (change): Update => addEdit(session, change),
    }
  );

const editClosing = (
  session: Session,
  edit: (
    closing: Data.TaggedEnum.Value<RunPhase, "Closing">
  ) => Partial<Data.TaggedEnum.Args<RunPhase, "Closing">>
): Update =>
  RunPhase.$is("Closing")(session.phase)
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
    onSome: ([{ guide }, progress]): Update => {
      const requestId = session.lastRequestId + 1;

      return [
        {
          ...session,
          lastRequestId: requestId,
          phase: RunPhase.Adapting({ impossibleId: id, requestId }),
          planning: Planning.Calculating({ requestId }),
        },
        [
          Command.CalculatePlan({
            request: {
              ...planRequest(session, progress),
              inProgress: Guide.toInProgress(guide, {
                impossibleId: id,
                minute,
              }),
            },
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

  const { impossibleId } = session.phase;

  const [nextSession, saving] = editGuide(
    { ...readySession, phase: RunPhase.Following() },
    () => Option.some(Guide.Edit.Adapt({ impossibleId, plan }))
  );
  // This plan only covers the rest of the run, and may have replaced a full one.
  const [recalculated, calculating] = recalculate(nextSession);

  return [recalculated, [...saving, ...calculating]];
};

const isLatest = (session: Session, requestId: number): boolean =>
  requestId === session.lastRequestId;

export const update = (session: Session, message: Message): Update =>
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
    ConfirmedResult: () =>
      Option.match(activeRun(session), {
        onNone: (): Update => [session, []],
        onSome: ({ runId }): Update =>
          RunPhase.$is("Closing")(session.phase)
            ? [
                { ...session, maybeEnding: Option.some("Finish") },
                [
                  Command.FinishRun({
                    achieved: session.phase.achieved,
                    findings: session.phase.findings,
                    runId,
                  }),
                ],
              ]
            : [session, []],
      }),
    DelayedRunAction: (): Update => [{ ...session, isUnanswered: true }, []],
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
          onSome: (runId): Update => [
            { ...session, maybeEnding: Option.some("Discard") },
            [Command.DiscardRun({ runId })],
          ],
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
    FailedRunAction: (failure): Update => [failRunAction(session, failure), []],
    LeftClosing: (): Update => [
      { ...session, phase: RunPhase.Following() },
      [],
    ],
    OpenedClosing: (): Update =>
      Option.isSome(activeRun(session))
        ? [
            {
              ...session,
              // Decision 18: the player confirms the result, so nothing starts ticked.
              phase: RunPhase.Closing({
                achieved: [],
                detectedBySteam: [],
                findings: [],
              }),
            },
            [Command.DetectAchievements()],
          ]
        : [session, []],
    ReceivedPlan: ({ plan, requestId }): Update =>
      isLatest(session, requestId) ? receivePlan(session, plan) : [session, []],
    ReceivedProgress: (received) => receiveProgress(session, received),
    RemovedFinding: ({ entryId }) =>
      editClosing(session, ({ findings }) => ({
        findings: Array.filter(findings, (finding) => finding !== entryId),
      })),
    ReportedImpossible: ({ id, minute }) =>
      reportImpossible(session, { id, minute }),
    RequestedPlanAgain: () => recalculate(session),
    SkippedQuestion: ({ factId }) =>
      recalculate({
        ...session,
        skippedQuestions: Array.dedupe([...session.skippedQuestions, factId]),
      }),
    StartedRun: ({ run, runId }): Update => {
      if (Option.isSome(activeRun(session))) {
        return [session, []];
      }

      const guide = Guide.start(run);

      return [
        {
          ...session,
          maybeStarting: Option.some({ guide, runId }),
          phase: RunPhase.Following(),
        },
        [Command.StartRun({ guide, runId })],
      ];
    },
    // The finished run is hidden at once: the profile may take a moment to drop it.
    SucceededEnding: ({ runId, version }) =>
      recalculate({
        ...receiveRun(session, { activeRun: null, version }),
        isUnanswered: false,
        maybeEnding: Option.none(),
        pendingEdits: withoutEditsOf(session, runId),
        phase: RunPhase.Following(),
        vetoes: noVetoes,
      }),
    SucceededEdit: ({ editId, ...saved }): Update => [
      {
        ...receiveGuide(session, saved),
        isUnanswered: false,
        pendingEdits: Array.filter(
          session.pendingEdits,
          (pending) => pending.editId !== editId
        ),
      },
      [],
    ],
    SucceededStart: (saved): Update => [
      {
        ...Option.match(session.maybeStarting, {
          onNone: () => session,
          onSome: ({ guide }) => receiveGuide(session, { ...saved, guide }),
        }),
        isUnanswered: false,
        maybeStarting: Option.none(),
      },
      [],
    ],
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

const withoutEditsOf = (
  { pendingEdits }: Session,
  runId: Ids.RunId
): readonly PendingEdit[] =>
  Array.filter(pendingEdits, (pending) => pending.runId !== runId);

const failRunAction = (
  session: Session,
  { action, reason, runId }: Data.TaggedEnum.Value<Message, "FailedRunAction">
): Session => {
  const failedSession: Session = {
    ...session,
    isUnanswered: false,
    maybeFailure: Option.some(reason),
  };

  return action === "Start" || action === "Save"
    ? {
        ...failedSession,
        maybeStarting: Option.none(),
        // The rest were made on top of what the server has just refused.
        pendingEdits: withoutEditsOf(session, runId),
      }
    : { ...failedSession, maybeEnding: Option.none() };
};
