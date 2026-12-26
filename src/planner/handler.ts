import { Schema } from "effect";

import { Planner } from "#contracts";

import { makePlanner } from "./plan.ts";

const decode = Schema.decodeUnknownSync(Planner.WorkerRequest);

/** What the worker does with each message. Null when there is no answer. */
export const makeHandler = () => {
  let plan: ReturnType<typeof makePlanner> | null = null;
  return (data: unknown): Planner.WorkerResponse | null => {
    let requestId: number | null = null;
    try {
      const message = decode(data);
      if (message.type === "load") {
        plan = makePlanner(message.catalog);
        return null;
      }
      ({ requestId } = message);
      if (plan === null) {
        throw new Error("The catalog has not been loaded");
      }
      return { plan: plan(message.request), requestId, type: "planned" };
    } catch (error) {
      return {
        message: error instanceof Error ? error.message : String(error),
        requestId,
        type: "failed",
      };
    }
  };
};
