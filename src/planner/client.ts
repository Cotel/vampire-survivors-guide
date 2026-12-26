import type { Catalog, Planner } from "#contracts";

export interface PlannerClient {
  /** Only the answer to the last call reaches the listener. */
  readonly plan: (requestId: number, request: Planner.PlanRequest) => void;
  readonly close: () => void;
}

/** What the client uses of a Worker, so tests can pass their own. */
export type PlannerWorker = Pick<
  Worker,
  "addEventListener" | "postMessage" | "terminate"
>;

const startWorker = (): PlannerWorker =>
  new Worker(new URL("worker.ts", import.meta.url), { type: "module" });

/**
 * Runs the planner off the main thread. A new request while one is being
 * calculated waits, and replaces any other that was waiting.
 */
export const makePlannerClient = (
  catalog: Catalog.Catalog,
  listener: (response: Planner.WorkerResponse) => void,
  worker: PlannerWorker = startWorker()
): PlannerClient => {
  let busy = false;
  let waiting: Planner.WorkerRequest | null = null;
  let last: number | null = null;
  const send = (message: Planner.WorkerRequest) => {
    worker.postMessage(message, []);
  };
  const settle = (response: Planner.WorkerResponse) => {
    busy = false;
    if (waiting !== null) {
      busy = true;
      send(waiting);
      waiting = null;
    } else if (response.requestId === last || response.requestId === null) {
      listener(response);
    }
  };
  worker.addEventListener(
    "message",
    ({ data }: MessageEvent<Planner.WorkerResponse>) => {
      settle(data);
    }
  );
  worker.addEventListener("error", ({ message }: ErrorEvent) => {
    settle({ message, requestId: last, type: "failed" });
  });
  send({ catalog, type: "load" });
  return {
    close: () => {
      worker.terminate();
    },
    plan: (requestId, request) => {
      last = requestId;
      const message = { request, requestId, type: "plan" } as const;
      if (busy) {
        waiting = message;
      } else {
        busy = true;
        send(message);
      }
    },
  };
};
