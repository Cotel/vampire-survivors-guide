import * as Domain from "@alchemy.run/domain";
import { Array, Effect, Struct } from "effect";

import { Progress as ProgressContract } from "#contracts";

import { Session } from "../Session.middleware.ts";
import { mustOwn, NotOwner } from "./NotOwner.rejection.ts";
import { MAX_OPERATIONS } from "./Operation.ts";
import type { MarkUpdate, StoredOperation } from "./Operation.ts";
import { Profile } from "./Profile.aggregate.ts";

const updateMarks = (
  marks: ProgressContract.Marks,
  updates: readonly MarkUpdate[]
): ProgressContract.Marks => {
  const next = new Map(Object.entries(marks));

  for (const { entryId, mark } of updates) {
    if (mark) {
      next.set(entryId, mark);
    } else {
      next.delete(entryId);
    }
  }

  return Object.fromEntries(next);
};

const append = (
  progress: ProgressContract.Progress,
  event: {
    readonly operation: StoredOperation;
    readonly updates: readonly MarkUpdate[];
  }
): ProgressContract.Progress => {
  const { at, counters, kind, operationId, summary, undone } = event.operation;

  return {
    ...progress,
    ...(counters && { counters }),
    marks: updateMarks(progress.marks, event.updates),
    operations: Array.takeRight(
      [...progress.operations, { at, kind, operationId, summary, undone }],
      MAX_OPERATIONS
    ),
    revision: progress.revision + 1,
  };
};

export class Progress extends Domain.View(
  "Progress",
  {
    evolve: {
      EntriesMarked: append,
      ImportApplied: append,
      OperationUndone: (progress, { counters, operationId, updates }) => ({
        ...Struct.omit(progress, ["counters"]),
        ...(counters && { counters }),
        marks: updateMarks(progress.marks, updates),
        operations: Array.map(progress.operations, (operation) =>
          operation.operationId === operationId
            ? { ...operation, undone: true }
            : operation
        ),
        revision: progress.revision + 1,
      }),
      ProfileConfigured: (progress, { setup }) => ({ ...progress, setup }),
      RunAdapted: (progress, { guide, objectives }) => ({
        ...progress,
        activeRun: progress.activeRun && {
          ...progress.activeRun,
          guide,
          objectives,
        },
      }),
      RunDiscarded: (progress) => ({ ...progress, activeRun: null }),
      RunFinished: (progress, event) => ({
        ...append(progress, event),
        activeRun: null,
      }),
      RunStarted: (progress, { run }) => ({ ...progress, activeRun: run }),
    },
    from: [Profile],
    initial: {
      activeRun: null,
      marks: {},
      operations: [],
      revision: 0,
      setup: null,
    },
    key: Profile,
    middleware: [Session],
    rejects: [NotOwner],
    state: ProgressContract.Progress,
  },
  { description: "Everything one player has done, for that player only." }
) {}

export const ProgressLive = Progress.toLayer(
  Effect.succeed(
    Effect.fn("Progress.validate")(function* (request) {
      yield* mustOwn(request.key.id);
    })
  )
);
