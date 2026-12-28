import { Schema } from "effect";

import { Catalog } from "#catalog";

import * as Ids from "./Ids.ts";

const MAX_ENTRIES = 5000;
const MAX_GUIDE_CHARACTERS = 64 * 1024;
const MAX_COUNTED = 500;

export const EntryIds = Schema.Array(Catalog.EntryId).check(
  Schema.isMaxLength(MAX_ENTRIES)
);

export const Source = Schema.Literals(["manual", "steam", "save", "run"]);
export type Source = typeof Source.Type;

/** A missing entry means nobody knows yet, which is not the same as `denied`. */
export const Mark = Schema.Struct({
  sources: Schema.Array(Source),
  status: Schema.Literals(["confirmed", "denied"]),
});
export type Mark = typeof Mark.Type;

export const Marks = Schema.Record(Schema.String, Mark);
export type Marks = typeof Marks.Type;

export const Setup = Schema.Struct({
  dlcs: Schema.Array(Catalog.PackId),
  gameVersion: Schema.String.check(
    Schema.isMinLength(1),
    Schema.isMaxLength(32)
  ),
  platform: Schema.Literal("steam"),
});
export type Setup = typeof Setup.Type;

/** The interface owns its shape. The server only limits its size. */
export const Guide = Schema.Json.check(
  Schema.makeFilter(
    (guide) => JSON.stringify(guide).length <= MAX_GUIDE_CHARACTERS,
    { description: "a guide of at most 64 KB" }
  )
);

export const ActiveRun = Schema.Struct({
  guide: Guide,
  objectives: EntryIds,
  runId: Ids.RunId,
  /** ISO 8601, UTC. */
  startedAt: Schema.String,
});
export type ActiveRun = typeof ActiveRun.Type;

export const OperationId = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(64)
);
export type OperationId = typeof OperationId.Type;

/** How many entries an operation touched, for the interface to put in words. */
export const Summary = Schema.Struct({
  cleared: Schema.Int,
  confirmed: Schema.Int,
  denied: Schema.Int,
});
export type Summary = typeof Summary.Type;

export const Operation = Schema.Struct({
  /** ISO 8601, UTC. */
  at: Schema.String,
  kind: Schema.Literals(["manual", "import", "run"]),
  operationId: OperationId,
  summary: Summary,
  undone: Schema.Boolean,
});
export type Operation = typeof Operation.Type;

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

/** Lifetime totals the game keeps, as they were when the save was written. */
export const Counters = Schema.Struct({
  /** Enemies defeated, of any kind. Absent = the save does not say. */
  defeated: Schema.optionalKey(Count),
  /** Only the enemies some `Binding.counts` names, by the game's own id. */
  defeatedBy: Schema.optionalKey(
    Schema.Record(Schema.String, Count).check(
      Schema.isMaxProperties(MAX_COUNTED)
    )
  ),
  /** Pickups found, by the game's own id (`Entity.gameId`). */
  found: Schema.Record(Schema.String, Count).check(
    Schema.isMaxProperties(MAX_COUNTED)
  ),
});
export type Counters = typeof Counters.Type;

export const Progress = Schema.Struct({
  activeRun: Schema.NullOr(ActiveRun),
  /** From the last save imported. Absent = unknown, which is not zero. */
  counters: Schema.optionalKey(Counters),
  marks: Marks,
  /** The latest ones, oldest first. Only these can be undone. */
  operations: Schema.Array(Operation),
  /** Goes up whenever the marks or the counters change. An import is checked against it. */
  revision: Schema.Int,
  setup: Schema.NullOr(Setup),
});
export type Progress = typeof Progress.Type;

export const ManualMark = Schema.Struct({
  entryId: Catalog.EntryId,
  /** `unknown` withdraws what was said by hand and keeps other sources. */
  status: Schema.Literals(["confirmed", "denied", "unknown"]),
});
export type ManualMark = typeof ManualMark.Type;

export const ImportSource = Schema.Literals(["steam", "save"]);
export type ImportSource = typeof ImportSource.Type;

/** What an import says. An entry outside `covered` says nothing. */
export const Observation = Schema.Struct({
  /** Only a save has them. */
  counters: Schema.optionalKey(Counters),
  covered: EntryIds,
  present: EntryIds,
  source: ImportSource,
  /** Names the source gave that no catalog binding recognises. */
  unmapped: Schema.Array(Schema.String),
});
export type Observation = typeof Observation.Type;

export const Discrepancy = Schema.Struct({
  entryId: Catalog.EntryId,
  /**
   * `missing`: confirmed here, absent from the import.
   * `denied`: denied by hand here, present in the import.
   */
  reason: Schema.Literals(["missing", "denied"]),
});
export type Discrepancy = typeof Discrepancy.Type;

export const Resolution = Schema.Struct({
  entryId: Catalog.EntryId,
  keep: Schema.Literals(["mine", "import"]),
});
export type Resolution = typeof Resolution.Type;

export const ImportPreview = Schema.Struct({
  additions: EntryIds,
  discrepancies: Schema.Array(Discrepancy),
  unmapped: Schema.Array(Schema.String),
});
export type ImportPreview = typeof ImportPreview.Type;

/** Steam's API names: every achievement it tracks, and the ones achieved. */
export const SteamAchievementList = Schema.Struct({
  achieved: Schema.Array(Schema.String),
  tracked: Schema.Array(Schema.String),
});
export type SteamAchievementList = typeof SteamAchievementList.Type;
