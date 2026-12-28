import * as Domain from "@alchemy.run/domain";

import * as Ids from "../Ids.ts";
import * as Progress from "../Progress.ts";
import { Session } from "../Session.middleware.ts";
import { NotOwner } from "./NotOwner.rejection.ts";
import { RunNotActive } from "./RunNotActive.rejection.ts";

/** Another device changed the guide first: make the change again on this one. */
export class GuideChanged extends Domain.Rejection("GuideChanged", {
  guide: Progress.Guide,
}) {}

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
      /** The guide the change was made on. */
      replaces: Progress.Guide,
      runId: Ids.RunId,
    },
    middleware: [Session],
    rejects: [NotOwner, RunNotActive, GuideChanged],
  },
  { description: "Replace the guide of the run in progress." }
) {}
