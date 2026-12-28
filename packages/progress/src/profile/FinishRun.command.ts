import * as Domain from "@alchemy.run/domain";
import { Schema } from "effect";

import * as Ids from "../Ids.ts";
import * as Progress from "../Progress.ts";
import { Session } from "../Session.middleware.ts";
import { NotOwner } from "./NotOwner.rejection.ts";
import { MarkUpdate, StoredOperation } from "./Operation.ts";
import { RunAlreadyFinished } from "./RunAlreadyFinished.rejection.ts";
import { RunNotActive } from "./RunNotActive.rejection.ts";

export class RunFinished extends Domain.Event("RunFinished", {
  operation: StoredOperation,
  updates: Schema.Array(MarkUpdate),
}) {}

export class FinishRun extends Domain.Command(
  "FinishRun",
  {
    events: [RunFinished],
    input: {
      /** The goals of the run that were really met. */
      achieved: Progress.EntryIds,
      /** What was obtained without being a goal. */
      findings: Progress.EntryIds,
      profileId: Ids.ProfileId,
      runId: Ids.RunId,
    },
    middleware: [Session],
    rejects: [NotOwner, RunNotActive, RunAlreadyFinished],
  },
  { description: "Close the run, confirming only what was achieved." }
) {}
