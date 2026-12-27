import { Data, Effect, Option, Schema } from "effect";

import type { Catalog } from "#contracts";
import { Planner } from "#contracts";

export class WorkerUnavailable extends Data.TaggedError("WorkerUnavailable") {}

export class SendFailed extends Data.TaggedError("SendFailed") {}

export interface PlannerClient {
  readonly plan: (
    requestId: number,
    request: Planner.PlanRequest
  ) => Effect.Effect<void, SendFailed | WorkerUnavailable>;
}

export type PlannerWorker = Pick<
  Worker,
  "addEventListener" | "removeEventListener" | "postMessage" | "terminate"
>;

const startWorker = (): PlannerWorker =>
  new Worker(new URL("worker.ts", import.meta.url), { type: "module" });

const Requests = Schema.toTaggedUnion("type")(Planner.WorkerRequest);

type Job = typeof Requests.cases.plan.Type;

const State = Schema.TaggedUnion({
  Idle: {},
  Running: {
    requestId: Schema.Finite,
    maybeWaiting: Schema.Option(Requests.cases.plan),
  },
  Stopped: {},
});

type State = typeof State.Type;

const enqueue = (current: State, job: Job) =>
  State.match(current, {
    Idle: () =>
      State.cases.Running.make({
        requestId: job.requestId,
        maybeWaiting: Option.none(),
      }),
    Running: ({ requestId }) =>
      State.cases.Running.make({ requestId, maybeWaiting: Option.some(job) }),
    Stopped: () => State.cases.Stopped.make({}),
  });

const decode = Schema.decodeUnknownEffect(Planner.WorkerResponse);

interface Options {
  readonly catalog: Catalog.Catalog;
  readonly listener: (response: Planner.WorkerResponse) => void;
  readonly start?: () => PlannerWorker;
}

export const makePlannerClient = Effect.fn("Planner.open")(function* ({
  catalog,
  listener,
  start = startWorker,
}: Options) {
  const worker = yield* Effect.acquireRelease(
    Effect.try({ try: start, catch: () => new WorkerUnavailable() }),
    (resource) =>
      Effect.sync(() => {
        resource.terminate();
      })
  );

  let state: State = State.cases.Idle.make({});

  const send = (message: Planner.WorkerRequest) =>
    Effect.try({
      try: () => {
        worker.postMessage(message, []);
      },
      catch: () => new SendFailed(),
    });

  const submit = (job: Job) =>
    Effect.suspend((): Effect.Effect<void, SendFailed | WorkerUnavailable> => {
      const next = enqueue(state, job);
      if (State.guards.Stopped(next)) {
        return Effect.fail(new WorkerUnavailable());
      }

      return Effect.gen(function* () {
        if (Option.isNone(next.maybeWaiting)) {
          yield* send(job);
        }
        state = next;
      });
    });

  const stop = (message: string) => {
    const current = state;
    state = State.cases.Stopped.make({});
    if (State.guards.Running(current)) {
      const requestId = Option.match(current.maybeWaiting, {
        onNone: () => current.requestId,
        onSome: (job) => job.requestId,
      });
      listener({ type: "failed", requestId, message });
    }
  };

  const receive = Effect.fn("Planner.receive")(function* (data: unknown) {
    const response = yield* decode(data);
    if (response.type === "failed" && response.requestId === null) {
      stop(response.message);
      return;
    }
    if (
      !State.guards.Running(state) ||
      response.requestId !== state.requestId
    ) {
      return;
    }

    const { maybeWaiting } = state;
    state = State.cases.Idle.make({});
    if (Option.isSome(maybeWaiting)) {
      const job = maybeWaiting.value;
      yield* submit(job).pipe(
        Effect.catch(() =>
          Effect.sync(() => {
            listener({
              type: "failed",
              requestId: job.requestId,
              message: "Could not send planner request",
            });
          })
        )
      );
    } else {
      listener(response);
    }
  });

  const context = yield* Effect.context();
  const run = Effect.runSyncWith(context);
  const onMessage = ({ data }: MessageEvent<unknown>) => {
    run(
      Effect.catchTag(receive(data), "SchemaError", () =>
        Effect.sync(() => {
          stop("Invalid planner response");
        })
      )
    );
  };
  const onError = () => {
    stop("Planner worker unavailable");
  };

  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      state = State.cases.Stopped.make({});
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      worker.removeEventListener("messageerror", onError);
    })
  );

  worker.addEventListener("message", onMessage);
  worker.addEventListener("error", onError);
  worker.addEventListener("messageerror", onError);
  yield* send({ catalog, type: "load" });

  const plan = Effect.fn("Planner.plan")(function* (
    requestId: number,
    request: Planner.PlanRequest
  ) {
    yield* submit({ type: "plan", requestId, request });
  });

  return { plan } satisfies PlannerClient;
});
