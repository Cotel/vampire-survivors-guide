import * as Domain from "@alchemy.run/domain";
import { Schema } from "effect";

import * as Ids from "../Ids.ts";
import * as Progress from "../Progress.ts";
import { Session } from "../Session.middleware.ts";
import { NotOwner } from "./NotOwner.rejection.ts";
import { MarkUpdate } from "./Operation.ts";

/** It never existed, or it is too old to undo. */
export class OperationNotFound extends Domain.Rejection("OperationNotFound") {}

export class OperationUndone extends Domain.Event("OperationUndone", {
  operationId: Progress.OperationId,
  /** The ones left after undoing. Absent = none. */
  counters: Schema.optionalKey(Progress.Counters),
  updates: Schema.Array(MarkUpdate),
}) {}

export class UndoOperation extends Domain.Command(
  "UndoOperation",
  {
    events: [OperationUndone],
    input: { operationId: Progress.OperationId, profileId: Ids.ProfileId },
    middleware: [Session],
    rejects: [NotOwner, OperationNotFound],
  },
  { description: "Undo one operation, keeping what every other one said." }
) {}
