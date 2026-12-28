import { Data } from "effect";

/** No worker could be started, or the planner is already closed. */
export class WorkerUnavailable extends Data.TaggedError("WorkerUnavailable") {}

export class SendFailed extends Data.TaggedError("SendFailed") {}

/** It died, or could not read what it was sent. */
export class WorkerFailed extends Data.TaggedError("WorkerFailed") {}

export class InvalidResponse extends Data.TaggedError("InvalidResponse") {}

/** The search itself failed; the worker can still answer other requests. */
export class CalculationFailed extends Data.TaggedError("CalculationFailed") {}

/** A newer request took its place. */
export class Superseded extends Data.TaggedError("Superseded") {}

export type PlanFailure =
  | WorkerUnavailable
  | SendFailed
  | WorkerFailed
  | InvalidResponse
  | CalculationFailed
  | Superseded;
