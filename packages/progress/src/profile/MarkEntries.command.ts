import * as Domain from "@alchemy.run/domain";
import { Schema } from "effect";

import * as Ids from "../Ids.ts";
import * as Progress from "../Progress.ts";
import { Session } from "../Session.middleware.ts";
import { NotOwner } from "./NotOwner.rejection.ts";
import { MarkUpdate, StoredOperation } from "./Operation.ts";

export class EntriesMarked extends Domain.Event("EntriesMarked", {
  operation: StoredOperation,
  updates: Schema.Array(MarkUpdate),
}) {}

export class MarkEntries extends Domain.Command(
  "MarkEntries",
  {
    events: [EntriesMarked],
    input: {
      marks: Schema.Array(Progress.ManualMark).check(Schema.isMaxLength(5000)),
      profileId: Ids.ProfileId,
    },
    middleware: [Session],
    rejects: [NotOwner],
  },
  { description: "Say by hand what is done, not done or unknown." }
) {}
