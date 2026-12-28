import * as Domain from "@alchemy.run/domain";
import { Schema } from "effect";

import * as Ids from "../Ids.ts";
import * as Progress from "../Progress.ts";
import { Session } from "../Session.middleware.ts";
import { NotOwner } from "./NotOwner.rejection.ts";
import { MarkUpdate, StoredOperation } from "./Operation.ts";

/** The progress changed after the differences were shown: show them again. */
export class StalePreview extends Domain.Rejection("StalePreview", {
  revision: Schema.Int,
}) {}

export class ImportApplied extends Domain.Event("ImportApplied", {
  operation: StoredOperation,
  updates: Schema.Array(MarkUpdate),
}) {}

export class ApplyImport extends Domain.Command(
  "ApplyImport",
  {
    events: [ImportApplied],
    input: {
      /** `observation.counters`, when the save has them. */
      counters: Schema.optionalKey(Progress.Counters),
      expectedRevision: Schema.Int,
      present: Progress.EntryIds,
      profileId: Ids.ProfileId,
      /** A discrepancy left out keeps what the player already had. */
      resolutions: Schema.Array(Progress.Resolution).check(
        Schema.isMaxLength(5000)
      ),
      source: Progress.ImportSource,
    },
    middleware: [Session],
    rejects: [NotOwner, StalePreview],
  },
  { description: "Save an import whose differences the player has reviewed." }
) {}
