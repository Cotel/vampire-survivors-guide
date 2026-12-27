/**
 * Planner contract. Owner: "Motor de recomendaciones".
 *
 * Everything here is plain JSON, so it can cross the Web Worker boundary and be
 * stored as `activeRun.guide`. The planner returns ids and numbers; names, steps
 * and spoiler flags are read from the catalog.
 */
import { Schema } from "effect";

import { Catalog, EntryId, Mode, PackId } from "./catalog.ts";

const Ids = Schema.Array(EntryId);
/** Minutes on the in-game clock. */
const Minute = Schema.Finite;

// ---------------------------------------------------------------------------
// Request
// ---------------------------------------------------------------------------

/** Only for this run; nothing is saved (decision 9). */
export const Vetoes = Schema.Struct({
  characters: Ids,
  stages: Ids,
  /** Weapons, passives and arcanas. */
  items: Ids,
});
export type Vetoes = typeof Vetoes.Type;

/** A run in progress that has to be adapted (decision 17). */
export const InProgress = Schema.Struct({
  character: EntryId,
  stage: EntryId,
  modes: Schema.Array(Mode),
  minute: Minute,
  /** What the player confirms they carry. */
  weapons: Ids,
  passives: Ids,
  arcanas: Ids,
  /** Goals that were planned, to report which ones are postponed. */
  planned: Ids,
  /** Goals already completed in this run. */
  achieved: Ids,
  /** "No puedo conseguir esto": goals or items. */
  impossible: Ids,
});
export type InProgress = typeof InProgress.Type;

export const PlanRequest = Schema.Struct({
  dlcs: Schema.Array(Schema.String),
  /** From `Progress.marks`: a missing key means unknown. */
  marks: Schema.Record(
    Schema.String,
    Schema.Struct({ status: Schema.Literals(["confirmed", "denied"]) })
  ),
  /** Omit when unknown: purchases then ask for confirmation. */
  gold: Schema.optionalKey(Schema.Finite),
  /**
   * What is left of a cumulative goal before the run, by objective id. Omit
   * the unknown ones. A goal counts when this fits in its `perRun`.
   */
  remaining: Schema.optionalKey(
    Schema.Record(
      Schema.String,
      Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
    )
  ),
  vetoes: Vetoes,
  /** Questions answered with "I don't know": not asked again. */
  skippedQuestions: Ids,
  inProgress: Schema.optionalKey(InProgress),
});
export type PlanRequest = typeof PlanRequest.Type;

// ---------------------------------------------------------------------------
// Result
// ---------------------------------------------------------------------------

export const Piece = Schema.Struct({
  id: EntryId,
  /** `required` serves a goal, `advice` fills a free slot. */
  role: Schema.Literals(["starting", "held", "required", "advice"]),
  /** Lying on the stage map, so it can be taken with every slot full. */
  fromFloor: Schema.Boolean,
  /** Goals of this run that need it. */
  goals: Ids,
  /** What to do if it never shows up. Only for `required`. */
  ifMissing: Schema.optionalKey(
    Schema.Struct({
      /** Items to look for instead. */
      use: Ids,
      loses: Ids,
      gains: Ids,
    })
  ),
});
export type Piece = typeof Piece.Type;

export const RunGoal = Schema.Struct({
  /**
   * An objective, or a `StepId` when the run does only that part of one: then
   * the step is what gets confirmed, never the objective.
   */
  id: EntryId,
  /** Clock it needs. Null when the catalog gives no time for it. */
  minute: Schema.NullOr(Minute),
  /** Goals of this same run that have to come first. */
  after: Ids,
});
export type RunGoal = typeof RunGoal.Type;

export const Run = Schema.Struct({
  /**
   * `complete`: finishes every goal listed. The others only when nothing can be
   * promised. `partial`: tries goals whose route has a gap, told in the
   * catalog's `verification.gaps`. `progress`: advances cumulative goals.
   * `luck`: only rare drops are left.
   */
  kind: Schema.Literals(["complete", "partial", "progress", "luck"]),
  character: EntryId,
  stage: EntryId,
  modes: Schema.Array(Mode),
  weapons: Schema.Array(Piece),
  passives: Schema.Array(Piece),
  arcanas: Schema.Array(Piece),
  /** In the order to do them. */
  goals: Schema.Array(RunGoal),
  /**
   * Fit in this run but are not counted: rare luck, routes with a gap
   * (`partial`), and cumulative ones that are not known to end in it.
   */
  extras: Schema.Array(
    Schema.Struct({
      id: EntryId,
      reason: Schema.Literals(["partial", "progress", "luck"]),
    })
  ),
  /** Earliest exit according to the goals with a known time. */
  exitMinute: Minute,
  /** Some goal has no known time: leave when it is done, not at `exitMinute`. */
  openEnded: Schema.Boolean,
  /** Goals out of reach today that this run makes possible. */
  opens: Ids,
});
export type Run = typeof Run.Type;

export const Alternative = Schema.Struct({
  /** `shorter`: at most two thirds of the time. `opens-more`: unblocks more goals. */
  kind: Schema.Literals(["shorter", "opens-more"]),
  run: Run,
});
export type Alternative = typeof Alternative.Type;

export const MenuAction = Schema.Struct({
  goal: EntryId,
  gold: Schema.optionalKey(Schema.Finite),
  /** The balance is unknown: ask whether the player can pay. */
  confirmGold: Schema.Boolean,
  /** Goals out of reach today that it makes possible. */
  opens: Ids,
});
export type MenuAction = typeof MenuAction.Type;

export const Blocker = Schema.Struct({
  goal: EntryId,
  /**
   * `later`: possible now, just not in this run. `requirement`: something in the
   * game comes first. `profile`: we do not know whether the player has `fact`.
   * `catalog`: the guide has a hole. `luck`: only by exceptional luck.
   * `vetoed`: only this run's vetoes prevent it. `dlc`: it needs `fact`, which
   * belongs to a DLC the player does not own. Goals that declare it in
   * `alsoPacks` go in `excluded` instead.
   */
  reason: Schema.Literals([
    "later",
    "requirement",
    "profile",
    "catalog",
    "luck",
    "vetoed",
    "dlc",
  ]),
  /** The missing fact, when there is one. */
  fact: Schema.optionalKey(EntryId),
  /** First thing the player can do today to get there. */
  first: Schema.optionalKey(EntryId),
});
export type Blocker = typeof Blocker.Type;

/**
 * A goal that takes several DLCs when the player has some, but not all. It does
 * not count in `progress`; this is only to tell why.
 */
export const Excluded = Schema.Struct({
  goal: EntryId,
  /** The DLCs left to have it. */
  missing: Schema.NonEmptyArray(PackId),
});
export type Excluded = typeof Excluded.Type;

export const Count = Schema.Struct({
  done: Schema.Finite,
  total: Schema.Finite,
});

export const Plan = Schema.Struct({
  catalogVersion: Schema.String,
  /** What to show first. */
  next: Schema.Literals(["run", "menu", "question", "blocked", "complete"]),
  run: Schema.NullOr(Run),
  /** No other run finishes more goals. False when the search hit its limit. */
  proven: Schema.Boolean,
  alternatives: Schema.Array(Alternative),
  menu: Schema.Array(MenuAction),
  /**
   * Goals of the best run once the confirmed actions of `menu` are done, when
   * that beats `run`.
   */
  afterMenu: Schema.NullOr(Schema.Finite),
  /**
   * Asked only when nothing can be played or done without it (decision 14), or
   * when `run` could repeat a step: then `fact` is a `StepId`, and `run` is what
   * to play if the player does not know.
   */
  question: Schema.NullOr(Schema.Struct({ fact: EntryId, unblocks: Ids })),
  blockers: Schema.Array(Blocker),
  excluded: Schema.Array(Excluded),
  /** Goals planned before adapting that no longer fit. */
  postponed: Ids,
  progress: Schema.Struct({
    /** Unique goals (decision 19). */
    unique: Count,
    achievement: Count,
    unlock: Count,
    collection: Count,
    secret: Count,
    /**
     * Every goal is done, or can still be with confirmed data only. False while
     * a catalog gap has `blocksCertification` or some goal is out of reach.
     * Other gaps are notes, and doubts about inactive DLCs do not matter.
     */
    certified: Schema.Boolean,
  }),
});
export type Plan = typeof Plan.Type;

// ---------------------------------------------------------------------------
// Web Worker protocol
// ---------------------------------------------------------------------------

/** Send `load` once, then `plan`. Only the answer to the last `plan` arrives. */
export const WorkerRequest = Schema.Union([
  Schema.Struct({ type: Schema.Literal("load"), catalog: Catalog }),
  Schema.Struct({
    type: Schema.Literal("plan"),
    requestId: Schema.Finite,
    request: PlanRequest,
  }),
]);
export type WorkerRequest = typeof WorkerRequest.Type;

export const WorkerResponse = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("planned"),
    requestId: Schema.Finite,
    plan: Plan,
  }),
  Schema.Struct({
    type: Schema.Literal("failed"),
    requestId: Schema.NullOr(Schema.Finite),
    message: Schema.String,
  }),
]);
export type WorkerResponse = typeof WorkerResponse.Type;
