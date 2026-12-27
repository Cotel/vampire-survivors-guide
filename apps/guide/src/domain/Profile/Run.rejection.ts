import * as Domain from "@alchemy.run/domain";

import { Ids, Progress } from "#contracts";

/** Another run is still open: finish it or discard it first. */
export class RunInProgress extends Domain.Rejection("RunInProgress", {
  runId: Ids.RunId,
}) {}

export class RunNotActive extends Domain.Rejection("RunNotActive") {}

/** This run was already closed with a different result, or was undone. */
export class RunAlreadyFinished extends Domain.Rejection("RunAlreadyFinished", {
  operationId: Progress.OperationId,
}) {}
