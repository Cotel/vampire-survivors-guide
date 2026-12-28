import * as Domain from "@alchemy.run/domain";

import * as Ids from "../Ids.ts";
import * as Progress from "../Progress.ts";
import { Session } from "../Session.middleware.ts";
import { NotOwner } from "./NotOwner.rejection.ts";
import { RunAlreadyFinished } from "./RunAlreadyFinished.rejection.ts";

/** Another run is still open: finish it or discard it first. */
export class RunInProgress extends Domain.Rejection("RunInProgress", {
  runId: Ids.RunId,
}) {}

export class RunStarted extends Domain.Event("RunStarted", {
  run: Progress.ActiveRun,
}) {}

export class StartRun extends Domain.Command(
  "StartRun",
  {
    events: [RunStarted],
    input: {
      guide: Progress.Guide,
      objectives: Progress.EntryIds,
      profileId: Ids.ProfileId,
      runId: Ids.RunId,
    },
    middleware: [Session],
    rejects: [NotOwner, RunInProgress, RunAlreadyFinished],
  },
  { description: "Start a run and keep its guide for every device." }
) {}
