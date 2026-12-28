import { Array, Option, Record, Schema } from "effect";

import { Catalog } from "#catalog";

import * as Ids from "../Ids.ts";
import * as Progress from "../Progress.ts";

/** What each source says about one entry. */
export const Evidence = Schema.Struct({
  manual: Schema.NullOr(Schema.Literals(["confirmed", "denied"])),
  run: Schema.Boolean,
  save: Schema.Boolean,
  steam: Schema.Boolean,
});
export type Evidence = typeof Evidence.Type;

export const Ledger = Schema.Record(Schema.String, Evidence);
export type Ledger = typeof Ledger.Type;

/** One statement by one source. An operation keeps its own, so undoing it never touches another's. */
export const Change = Schema.Struct({
  entryId: Catalog.EntryId,
  source: Progress.Source,
  status: Schema.Literals(["confirmed", "denied", "unknown"]),
});
export type Change = typeof Change.Type;

export const ClosedRun = Schema.Struct({
  confirmed: Progress.EntryIds,
  runId: Ids.RunId,
});

export const StoredOperation = Schema.Struct({
  ...Progress.Operation.fields,
  changes: Schema.Array(Change),
  /** The totals an import brought. */
  counters: Schema.optionalKey(Progress.Counters),
  run: Schema.NullOr(ClosedRun),
});
export type StoredOperation = typeof StoredOperation.Type;

/** The mark an entry is left with. Null takes it out of the progress. */
export const MarkUpdate = Schema.Struct({
  entryId: Catalog.EntryId,
  mark: Schema.NullOr(Progress.Mark),
});
export type MarkUpdate = typeof MarkUpdate.Type;

/** Older operations stay in the marks, but can no longer be undone. */
export const MAX_OPERATIONS = 50;

const nothing: Evidence = {
  manual: null,
  run: false,
  save: false,
  steam: false,
};

const isEmpty = (evidence: Evidence) =>
  evidence.manual === null &&
  !evidence.run &&
  !evidence.save &&
  !evidence.steam;

const applyManual = (
  evidence: Evidence,
  status: Change["status"]
): Evidence => ({
  ...evidence,
  manual: status === "unknown" ? null : status,
});

const applyFinding = (
  evidence: Evidence,
  source: Exclude<Progress.Source, "manual">
): Evidence => ({
  ...evidence,
  manual: evidence.manual === "denied" ? null : evidence.manual,
  [source]: true,
});

const nextEvidence = (
  evidence: Evidence | undefined,
  change: Change
): Evidence | undefined => {
  if (change.source === "manual") {
    const next = applyManual(evidence ?? nothing, change.status);

    return isEmpty(next) ? undefined : next;
  }

  // Otherwise the player accepted an import that does not have the entry.
  return change.status === "confirmed"
    ? applyFinding(evidence ?? nothing, change.source)
    : undefined;
};

/** Copies the ledger once, however many changes: Workers have little CPU time. */
export const applyChanges = (
  ledger: Ledger,
  changes: readonly Change[]
): Ledger => {
  const evidences = new Map(Object.entries(ledger));

  for (const change of changes) {
    const evidence = nextEvidence(evidences.get(change.entryId), change);

    if (evidence) {
      evidences.set(change.entryId, evidence);
    } else {
      evidences.delete(change.entryId);
    }
  }

  return Object.fromEntries(evidences);
};

/** The ledger after every operation that has not been undone. */
export const foldOperations = (
  baseline: Ledger,
  operations: readonly StoredOperation[]
) =>
  applyChanges(
    baseline,
    Array.flatMap(operations, ({ changes, undone }) => (undone ? [] : changes))
  );

/** The totals of the last import that has not been undone. */
export const latestCounters = (
  baseline: Progress.Counters | undefined,
  operations: readonly StoredOperation[]
) =>
  Array.reduce(operations, baseline, (counters, operation) =>
    operation.undone ? counters : (operation.counters ?? counters)
  );

const sourcesOf = (evidence: Evidence): readonly Progress.Source[] => [
  ...(evidence.manual === "confirmed" ? (["manual"] as const) : []),
  ...(evidence.steam ? (["steam"] as const) : []),
  ...(evidence.save ? (["save"] as const) : []),
  ...(evidence.run ? (["run"] as const) : []),
];

export const markOf = (evidence: Evidence): Progress.Mark =>
  evidence.manual === "denied"
    ? { sources: ["manual"], status: "denied" }
    : { sources: sourcesOf(evidence), status: "confirmed" };

export const markUpdates = (
  ledger: Ledger,
  entryIds: readonly Catalog.EntryId[]
): readonly MarkUpdate[] =>
  Array.map(Array.dedupe(entryIds), (entryId) => ({
    entryId,
    mark: Option.getOrNull(Option.map(Record.get(ledger, entryId), markOf)),
  }));

/** Counts the entries whose status really changed, not every one mentioned. */
export const summarize = (
  before: Ledger,
  updates: readonly MarkUpdate[]
): Progress.Summary => {
  const statusBefore = ({ entryId }: MarkUpdate) =>
    Option.getOrNull(
      Option.map(
        Record.get(before, entryId),
        (evidence) => markOf(evidence).status
      )
    );
  const count = (status: Progress.Mark["status"] | null) =>
    Array.countBy(
      updates,
      (update) =>
        (update.mark?.status ?? null) === status &&
        statusBefore(update) !== status
    );

  return {
    cleared: count(null),
    confirmed: count("confirmed"),
    denied: count("denied"),
  };
};
