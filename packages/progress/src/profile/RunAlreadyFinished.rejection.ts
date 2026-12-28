import * as Domain from "@alchemy.run/domain";

import * as Progress from "../Progress.ts";

/** This run was already closed with a different result, or was undone. */
export class RunAlreadyFinished extends Domain.Rejection("RunAlreadyFinished", {
  operationId: Progress.OperationId,
}) {}
