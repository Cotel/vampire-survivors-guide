import { Effect, Option, Schema } from "effect";

import { Planner } from "#contracts";

import { makePlanner } from "./plan.ts";

const decode = Schema.decodeUnknownEffect(Planner.WorkerRequest);

const failed = (
  requestId: number | null,
  message: string
): Planner.WorkerResponse => ({
  message,
  requestId,
  type: "failed",
});

export const makeHandler = () => {
  let maybePlan = Option.none<ReturnType<typeof makePlanner>>();

  return Effect.fn("Planner.handle")(function* (data: unknown) {
    const decoded = yield* Effect.option(decode(data));
    if (Option.isNone(decoded)) {
      return failed(null, "Invalid planner request");
    }

    const message = decoded.value;
    if (message.type === "load") {
      maybePlan = Option.some(makePlanner(message.catalog));
      return null;
    }
    const { requestId, request } = message;
    if (Option.isNone(maybePlan)) {
      return failed(requestId, "The catalog has not been loaded");
    }

    const plan = maybePlan.value;
    const response = yield* Effect.try({
      try: (): Planner.WorkerResponse => ({
        plan: plan(request),
        requestId,
        type: "planned",
      }),
      catch: () => failed(requestId, "Could not calculate plan"),
    }).pipe(Effect.catch(Effect.succeed));

    return response;
  });
};
