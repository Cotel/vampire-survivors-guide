import * as Domain from "@alchemy.run/domain";
import { Array, DateTime, Effect, Equal, Option, Schema } from "effect";

import type { Catalog } from "#catalog";

import * as Ids from "../Ids.ts";
import * as Progress from "../Progress.ts";
import { AdaptRun, GuideChanged, RunAdapted } from "./AdaptRun.command.ts";
import {
  ApplyImport,
  ImportApplied,
  StalePreview,
} from "./ApplyImport.command.ts";
import {
  ConfigureProfile,
  ProfileConfigured,
} from "./ConfigureProfile.command.ts";
import { DiscardRun, RunDiscarded } from "./DiscardRun.command.ts";
import { FinishRun, RunFinished } from "./FinishRun.command.ts";
import { EntriesMarked, MarkEntries } from "./MarkEntries.command.ts";
import { mustOwn } from "./NotOwner.rejection.ts";
import {
  applyChanges,
  foldOperations,
  latestCounters,
  Ledger,
  markUpdates,
  MAX_OPERATIONS,
  StoredOperation,
  summarize,
} from "./Operation.ts";
import type { Change } from "./Operation.ts";
import { RunAlreadyFinished } from "./RunAlreadyFinished.rejection.ts";
import { RunNotActive } from "./RunNotActive.rejection.ts";
import { RunInProgress, RunStarted, StartRun } from "./StartRun.command.ts";
import {
  OperationNotFound,
  OperationUndone,
  UndoOperation,
} from "./UndoOperation.command.ts";

export const ProfileState = Schema.Struct({
  activeRun: Schema.NullOr(Progress.ActiveRun),
  /** What the operations too old to undo left behind. */
  baseline: Ledger,
  baselineCounters: Schema.optionalKey(Progress.Counters),
  operations: Schema.Array(StoredOperation),
  revision: Schema.Int,
  setup: Schema.NullOr(Progress.Setup),
});
export type ProfileState = typeof ProfileState.Type;

const ledgerOf = (state: ProfileState) =>
  foldOperations(state.baseline, state.operations);

const countersOf = (state: ProfileState) =>
  latestCounters(state.baselineCounters, state.operations);

/** Only the changes that would leave the ledger different. */
const effective = (ledger: Ledger, changes: readonly Change[]) =>
  Array.filter(changes, (change) => {
    const evidence = ledger[change.entryId];

    if (change.source === "manual") {
      const manual = evidence?.manual ?? null;

      return manual !== (change.status === "unknown" ? null : change.status);
    }

    return change.status === "confirmed"
      ? evidence?.[change.source] !== true || evidence.manual === "denied"
      : evidence !== undefined;
  });

const record = (
  state: ProfileState,
  options: {
    readonly changes: readonly Change[];
    readonly counters?: Progress.Counters | undefined;
    readonly kind: Progress.Operation["kind"];
    readonly now: DateTime.Utc;
    readonly run: StoredOperation["run"];
  }
) => {
  const before = ledgerOf(state);
  const after = applyChanges(before, options.changes);
  const entryIds = Array.map(options.changes, ({ entryId }) => entryId);
  const updates = markUpdates(after, entryIds);

  return {
    operation: {
      at: DateTime.formatIso(options.now),
      changes: options.changes,
      ...(options.counters && { counters: options.counters }),
      kind: options.kind,
      operationId: `operation-${state.revision + 1}`,
      run: options.run,
      summary: summarize(before, updates),
      undone: false,
    },
    updates,
  };
};

const closingOf = (state: ProfileState, runId: Ids.RunId) =>
  Array.findFirst(
    state.operations,
    (operation) => operation.run?.runId === runId
  );

const sameEntries = (
  left: readonly Catalog.EntryId[],
  right: readonly Catalog.EntryId[]
) =>
  left.length === right.length &&
  Array.every(left, (entryId) => Array.contains(right, entryId));

const importChanges = (
  ledger: Ledger,
  command: Pick<ApplyImport, "present" | "resolutions" | "source">
): readonly Change[] => {
  const accepted = new Set(
    Array.map(
      Array.filter(command.resolutions, ({ keep }) => keep === "import"),
      ({ entryId }) => entryId
    )
  );
  const present = new Set(command.present);
  const additions = Array.filter(
    [...present],
    (entryId) => ledger[entryId]?.manual !== "denied" || accepted.has(entryId)
  );
  const removals = Array.filter(
    [...accepted],
    (entryId) => !present.has(entryId)
  );

  return effective(ledger, [
    ...Array.map(additions, (entryId): Change => ({
      entryId,
      source: command.source,
      status: "confirmed",
    })),
    ...Array.map(removals, (entryId): Change => ({
      entryId,
      source: command.source,
      status: "unknown",
    })),
  ]);
};

const append = (state: ProfileState, operation: StoredOperation) => {
  const operations = [...state.operations, operation];
  const [settled, recent] = Array.splitAt(
    operations,
    operations.length - MAX_OPERATIONS
  );

  const baselineCounters = latestCounters(state.baselineCounters, settled);

  return {
    ...state,
    baseline: foldOperations(state.baseline, settled),
    ...(baselineCounters && { baselineCounters }),
    operations: recent,
    revision: state.revision + 1,
  };
};

export class Profile extends Domain.Aggregate("Profile", {
  commands: [
    ConfigureProfile,
    MarkEntries,
    ApplyImport,
    StartRun,
    AdaptRun,
    FinishRun,
    DiscardRun,
    UndoOperation,
  ],
  decide: {
    AdaptRun: Effect.fn(function* (state, command) {
      yield* mustOwn(command.profileId);

      if (state.activeRun?.runId !== command.runId) {
        return yield* new RunNotActive();
      }

      if (!Equal.equals(state.activeRun.guide, command.replaces)) {
        return yield* new GuideChanged({ guide: state.activeRun.guide });
      }

      return [
        new RunAdapted({
          guide: command.guide,
          objectives: command.objectives,
        }),
      ];
    }),
    ApplyImport: Effect.fn(function* (state, command, { now }) {
      yield* mustOwn(command.profileId);

      if (state.revision !== command.expectedRevision) {
        return yield* new StalePreview({ revision: state.revision });
      }

      const changes = importChanges(ledgerOf(state), command);
      const counters = Equal.equals(command.counters, countersOf(state))
        ? undefined
        : command.counters;

      return Array.isReadonlyArrayNonEmpty(changes) || counters
        ? [
            new ImportApplied(
              record(state, {
                changes,
                counters,
                kind: "import",
                now,
                run: null,
              })
            ),
          ]
        : [];
    }),
    ConfigureProfile: Effect.fn(function* (_state, command) {
      yield* mustOwn(command.profileId);

      return [new ProfileConfigured({ setup: command.setup })];
    }),
    DiscardRun: Effect.fn(function* (state, command) {
      yield* mustOwn(command.profileId);

      const maybeClosing = closingOf(state, command.runId);

      if (Option.isSome(maybeClosing)) {
        return yield* new RunAlreadyFinished({
          operationId: maybeClosing.value.operationId,
        });
      }

      return state.activeRun?.runId === command.runId
        ? [new RunDiscarded({ runId: command.runId })]
        : [];
    }),
    FinishRun: Effect.fn(function* (state, command, { now }) {
      yield* mustOwn(command.profileId);

      const confirmed = Array.dedupe([
        ...command.achieved,
        ...command.findings,
      ]);
      const maybeClosing = closingOf(state, command.runId);

      if (Option.isSome(maybeClosing)) {
        const { operationId, run, undone } = maybeClosing.value;

        // Mobile and PC confirming the same run is one confirmation.
        if (!undone && run && sameEntries(run.confirmed, confirmed)) {
          return [];
        }

        return yield* new RunAlreadyFinished({ operationId });
      }

      if (state.activeRun?.runId !== command.runId) {
        return yield* new RunNotActive();
      }

      const changes = effective(
        ledgerOf(state),
        Array.map(confirmed, (entryId) => ({
          entryId,
          source: "run",
          status: "confirmed",
        }))
      );

      return [
        new RunFinished(
          record(state, {
            changes,
            kind: "run",
            now,
            run: { confirmed, runId: command.runId },
          })
        ),
      ];
    }),
    MarkEntries: Effect.fn(function* (state, command, { now }) {
      yield* mustOwn(command.profileId);

      const changes = effective(
        ledgerOf(state),
        Array.map(command.marks, ({ entryId, status }) => ({
          entryId,
          source: "manual",
          status,
        }))
      );

      return Array.isReadonlyArrayNonEmpty(changes)
        ? [
            new EntriesMarked(
              record(state, { changes, kind: "manual", now, run: null })
            ),
          ]
        : [];
    }),
    StartRun: Effect.fn(function* (state, command, { now }) {
      yield* mustOwn(command.profileId);

      if (state.activeRun?.runId === command.runId) {
        return [];
      }

      if (state.activeRun) {
        return yield* new RunInProgress({ runId: state.activeRun.runId });
      }

      const maybeClosing = closingOf(state, command.runId);

      if (Option.isSome(maybeClosing)) {
        return yield* new RunAlreadyFinished({
          operationId: maybeClosing.value.operationId,
        });
      }

      return [
        new RunStarted({
          run: {
            guide: command.guide,
            objectives: command.objectives,
            runId: command.runId,
            startedAt: DateTime.formatIso(now),
          },
        }),
      ];
    }),
    UndoOperation: Effect.fn(function* (state, command) {
      yield* mustOwn(command.profileId);

      const maybeOperation = Array.findFirst(
        state.operations,
        ({ operationId }) => operationId === command.operationId
      );

      if (Option.isNone(maybeOperation)) {
        return yield* new OperationNotFound();
      }

      if (maybeOperation.value.undone) {
        return [];
      }

      const others = Array.filter(
        state.operations,
        ({ operationId }) => operationId !== command.operationId
      );
      const ledger = foldOperations(state.baseline, others);
      const counters = latestCounters(state.baselineCounters, others);

      return [
        new OperationUndone({
          ...(counters && { counters }),
          operationId: command.operationId,
          updates: markUpdates(
            ledger,
            Array.map(maybeOperation.value.changes, ({ entryId }) => entryId)
          ),
        }),
      ];
    }),
  },
  evolve: {
    EntriesMarked: (state, { operation }) => append(state, operation),
    ImportApplied: (state, { operation }) => append(state, operation),
    OperationUndone: (state, { operationId }) => ({
      ...state,
      operations: Array.map(state.operations, (operation) =>
        operation.operationId === operationId
          ? { ...operation, undone: true }
          : operation
      ),
      revision: state.revision + 1,
    }),
    ProfileConfigured: (state, { setup }) => ({ ...state, setup }),
    RunAdapted: (state, { guide, objectives }) => ({
      ...state,
      activeRun: state.activeRun && { ...state.activeRun, guide, objectives },
    }),
    RunDiscarded: (state) => ({ ...state, activeRun: null }),
    RunFinished: (state, { operation }) => ({
      ...append(state, operation),
      activeRun: null,
    }),
    RunStarted: (state, { run }) => ({ ...state, activeRun: run }),
  },
  id: Ids.ProfileId,
  initial: {
    activeRun: null,
    baseline: {},
    operations: [],
    revision: 0,
    setup: null,
  },
  invariants: {
    /** A closed run never stays open, so no device can close it again. */
    AClosedRunIsNotActive: (state) =>
      state.activeRun === null ||
      !Array.some(
        state.operations,
        ({ run }) => run !== null && run.runId === state.activeRun?.runId
      ),
  },
  keyOf: (command) => command.profileId,
  state: ProfileState,
}) {}
