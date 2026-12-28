import { Cause, Context, Effect, Layer, Queue } from "effect";
import type { Scope } from "effect";

import * as PlanFailure from "./plan-failure.ts";
import type * as Protocol from "./protocol.ts";

export interface Connection {
  readonly send: (
    message: Protocol.Request
  ) => Effect.Effect<void, PlanFailure.SendFailed>;
  /** Not decoded yet. It fails once the worker can no longer answer. */
  readonly messages: Queue.Dequeue<unknown, PlanFailure.WorkerFailed>;
}

const startInBrowser = Effect.gen(function* () {
  const worker = yield* Effect.acquireRelease(
    Effect.try({
      try: () =>
        new Worker(new URL("worker.ts", import.meta.url), { type: "module" }),
      catch: () => new PlanFailure.WorkerUnavailable(),
    }),
    (resource) =>
      Effect.sync(() => {
        resource.terminate();
      })
  );
  const messages = yield* Effect.acquireRelease(
    Queue.unbounded<unknown, PlanFailure.WorkerFailed>(),
    Queue.shutdown
  );
  const onFailure = () => {
    Queue.failCauseUnsafe(messages, Cause.fail(new PlanFailure.WorkerFailed()));
  };

  worker.addEventListener("message", ({ data }: MessageEvent<unknown>) => {
    Queue.offerUnsafe(messages, data);
  });
  worker.addEventListener("error", onFailure);
  worker.addEventListener("messageerror", onFailure);

  return {
    messages,
    send: (message) =>
      Effect.try({
        try: () => {
          worker.postMessage(message, []);
        },
        catch: () => new PlanFailure.SendFailed(),
      }),
  } satisfies Connection;
});

/** The thread where the search runs. */
export class PlannerWorker extends Context.Service<
  PlannerWorker,
  {
    /** Each call starts another worker, which is terminated with its scope. */
    readonly start: Effect.Effect<
      Connection,
      PlanFailure.WorkerUnavailable,
      Scope.Scope
    >;
  }
>()("VampireSurvivorsGuide/PlannerWorker") {
  static readonly layerBrowser = Layer.succeed(
    PlannerWorker,
    PlannerWorker.of({ start: startInBrowser })
  );
}
