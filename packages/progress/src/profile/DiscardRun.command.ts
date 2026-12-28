import * as Domain from "@alchemy.run/domain";

import { Ids } from "#contracts";

import { Session } from "../Session.middleware.ts";
import { NotOwner } from "./NotOwner.rejection.ts";
import { RunAlreadyFinished } from "./RunAlreadyFinished.rejection.ts";

export class RunDiscarded extends Domain.Event("RunDiscarded", {
  runId: Ids.RunId,
}) {}

export class DiscardRun extends Domain.Command(
  "DiscardRun",
  {
    events: [RunDiscarded],
    input: { profileId: Ids.ProfileId, runId: Ids.RunId },
    middleware: [Session],
    rejects: [NotOwner, RunAlreadyFinished],
  },
  { description: "Leave the run in progress without confirming anything." }
) {}
