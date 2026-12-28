import * as Domain from "@alchemy.run/domain";

import * as Ids from "../Ids.ts";
import * as Progress from "../Progress.ts";
import { Session } from "../Session.middleware.ts";
import { NotOwner } from "./NotOwner.rejection.ts";
import { RunNotActive } from "./RunNotActive.rejection.ts";

export class RunAdapted extends Domain.Event("RunAdapted", {
  guide: Progress.Guide,
  objectives: Progress.EntryIds,
}) {}

export class AdaptRun extends Domain.Command(
  "AdaptRun",
  {
    events: [RunAdapted],
    input: {
      guide: Progress.Guide,
      objectives: Progress.EntryIds,
      profileId: Ids.ProfileId,
      runId: Ids.RunId,
    },
    middleware: [Session],
    rejects: [NotOwner, RunNotActive],
  },
  { description: "Replace the guide of the run in progress." }
) {}
