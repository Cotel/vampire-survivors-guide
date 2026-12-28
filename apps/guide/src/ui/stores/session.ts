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

export interface LocalGuide {
  readonly runId: Ids.RunId;
  readonly guide: Guide.Guide;
  readonly savesInFlight: number;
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
  readonly maybeLocalGuide: Option.Option<LocalGuide>;
  readonly maybeFailure: Option.Option<string>;
  /** Sent, and the server has not answered yet. */
  readonly maybeEnding: Option.Option<Ending>;
  /** The fact being saved: the profile takes a moment to show it. */
  readonly maybeAnswering: Option.Option<string>;
}

export type Ending = "Finish" | "Discard";
export type VetoKind = keyof Planner.Vetoes;
export type RunAction = "Start" | "Save" | Ending;

export type Message = Data.TaggedEnum<{
  ReceivedProgress: { readonly progress: Progress.Progress };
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
  SucceededRunAction: { readonly action: RunAction; readonly runId: Ids.RunId };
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
  SaveGuide: { readonly runId: Ids.RunId; readonly guide: Guide.Guide };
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
  lastRequestId: 0,
  maybeAnswering: Option.none(),
  maybeEnding: Option.none(),
  maybeFailure: Option.none(),
  maybeLocalGuide: Option.none(),
  maybePlan: Option.none(),
  maybeProgress: Option.none(),
  phase: RunPhase.Following(),
  planning: Planning.Idle(),
  skippedQuestions: [],
  vetoes: noVetoes,
};

/** The local copy wins until the profile catches up with what was just tapped. */
export const activeRun = (session: Session): Option.Option<ActiveRun> =>
  Option.orElse(session.maybeLocalGuide, () =>
    Option.flatMap(session.maybeProgress, ({ activeRun: saved }) =>
      saved === null
        ? Option.none()
        : Option.map(Guide.decode(saved.guide), (guide) => ({
            guide,
            runId: saved.runId,
          }))
    )
  );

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
  progress: Progress.Progress
): Update => {
  const savedRunId = progress.activeRun?.runId;
  const nextLocalGuide = Option.filter(
    session.maybeLocalGuide,
    ({ savesInFlight }) => savesInFlight > 0
  );
  const runChanged = Option.exists(
    activeRun(session),
    ({ runId }) => runId !== savedRunId && Option.isNone(nextLocalGuide)
  );
  const nothingNew = Option.exists(session.maybeProgress, (before) =>
    sameFacts(before, progress)
  );
  const nextSession: Session = {
    ...session,
    maybeAnswering: nothingNew ? session.maybeAnswering : Option.none(),
    maybeLocalGuide: nextLocalGuide,
    maybeProgress: Option.some(progress),
    phase: runChanged ? RunPhase.Following() : session.phase,
  };

  return nothingNew ? [nextSession, []] : recalculate(nextSession);
};

const saveGuide = (session: Session, { runId, guide }: ActiveRun): Update => {
  const savesInFlight = Option.match(session.maybeLocalGuide, {
    onNone: () => 0,
    onSome: (local) => local.savesInFlight,
  });

  return [
    {
      ...session,
      maybeLocalGuide: Option.some({
        guide,
        runId,
        savesInFlight: savesInFlight + 1,
      }),
    },
    [Command.SaveGuide({ guide, runId })],
  ];
};

const editGuide = (
  session: Session,
  edit: (guide: Guide.Guide) => Guide.Guide
): Update =>
  Option.match(activeRun(session), {
    onNone: (): Update => [session, []],
    onSome: ({ guide, runId }): Update =>
      saveGuide(session, { guide: edit(guide), runId }),
  });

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
    (guide) => Guide.adapt(guide, { impossibleId, plan })
  );
  // This plan only covers the rest of the run, and may have replaced a full one.
  const [recalculated, calculating] = recalculate(nextSession);

  return [recalculated, [...saving, ...calculating]];
};

const finishSave = (session: Session): Session => ({
  ...session,
  maybeLocalGuide: Option.map(session.maybeLocalGuide, (local) => ({
    ...local,
    savesInFlight: Math.max(0, local.savesInFlight - 1),
  })),
});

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
    FailedRunAction: ({ action, reason }): Update => [
      {
        ...finishFailedAction(session, action),
        maybeFailure: Option.some(reason),
      },
      [],
    ],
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
    ReceivedProgress: ({ progress }) => receiveProgress(session, progress),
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
          maybeLocalGuide: Option.some({ guide, runId, savesInFlight: 1 }),
          phase: RunPhase.Following(),
        },
        [Command.StartRun({ guide, runId })],
      ];
    },
    SucceededRunAction: ({ action }) => finishSucceededAction(session, action),
    ToggledGoal: ({ goalId }) =>
      editGuide(session, (guide) => Guide.toggleAchieved(guide, goalId)),
    ToggledPiece: ({ itemId }) =>
      editGuide(session, (guide) => Guide.toggleHeld(guide, itemId)),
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

const isSaving = (action: RunAction): boolean =>
  action === "Start" || action === "Save";

/** The finished run is hidden at once: the profile may take a moment to drop it. */
const finishSucceededAction = (session: Session, action: RunAction): Update =>
  isSaving(action)
    ? [finishSave(session), []]
    : recalculate({
        ...session,
        maybeEnding: Option.none(),
        maybeLocalGuide: Option.none(),
        maybeProgress: Option.map(session.maybeProgress, (progress) => ({
          ...progress,
          activeRun: null,
        })),
        phase: RunPhase.Following(),
        vetoes: noVetoes,
      });

const finishFailedAction = (session: Session, action: RunAction): Session => {
  if (action === "Start") {
    return { ...session, maybeLocalGuide: Option.none() };
  }

  return isSaving(action)
    ? finishSave(session)
    : { ...session, maybeEnding: Option.none() };
};
