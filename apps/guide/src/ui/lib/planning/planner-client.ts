import {
  Context,
  Deferred,
  Effect,
  Layer,
  Option,
  Predicate,
  Queue,
  RcRef,
  Ref,
  Schema,
  SynchronizedRef,
} from "effect";

import type { Catalog } from "#catalog";
import type { Planner } from "#planner/schema";

import * as PlanFailure from "./plan-failure.ts";
import { PlannerWorker } from "./planner-worker.ts";
import type { Connection } from "./planner-worker.ts";
import * as Protocol from "./protocol.ts";

interface Job {
  readonly answer: Deferred.Deferred<Planner.Plan, PlanFailure.PlanFailure>;
  readonly request: Planner.PlanRequest;
}

const decode = Schema.decodeUnknownEffect(Protocol.Response);

const openWorker = Effect.fnUntraced(function* (catalog: Catalog.Catalog) {
  const { start } = yield* PlannerWorker;
  const connection = yield* start;
  yield* connection.send({ catalog, type: "load" });

  return connection;
});

const receivePlan = Effect.fnUntraced(function* (
  { messages }: Connection,
  requestId: number
) {
  const response = yield* Queue.take(messages).pipe(
    Effect.flatMap(decode),
    Effect.catchTag("SchemaError", () =>
      Effect.fail(new PlanFailure.InvalidResponse())
    ),
    Effect.repeat({
      until: (received) =>
        received.requestId === null || received.requestId === requestId,
    })
  );

  return yield* Protocol.Response.match(response, {
    failed: (
      failure
    ): Effect.Effect<
      Planner.Plan,
      PlanFailure.CalculationFailed | PlanFailure.WorkerFailed
    > =>
      Effect.fail(
        failure.requestId === null
          ? new PlanFailure.WorkerFailed()
          : new PlanFailure.CalculationFailed()
      ),
    planned: ({ plan }) => Effect.succeed(plan),
  });
});

const neverReachedWorker = Predicate.or(
  Predicate.isTagged("WorkerUnavailable"),
  Predicate.isTagged("SendFailed")
);

const leavesWorkerUsable = Predicate.isTagged("CalculationFailed");

const make = Effect.fnUntraced(function* (catalog: Catalog.Catalog) {
  const worker = yield* RcRef.make({
    acquire: openWorker(catalog),
    idleTimeToLive: "Infinity",
  });
  const lastRequestId = yield* Ref.make(0);
  const jobs = yield* Queue.sliding<Job>(1);
  const latest = yield* SynchronizedRef.make(Option.none<Job>());

  const calculate = (request: Planner.PlanRequest) =>
    Effect.gen(function* () {
      const connection = yield* RcRef.get(worker);
      // Also finds out here if the worker died while nobody was waiting.
      yield* Effect.mapError(
        Queue.clear(connection.messages),
        () => new PlanFailure.WorkerUnavailable()
      );
      const requestId = yield* Ref.updateAndGet(lastRequestId, (id) => id + 1);
      yield* connection.send({ request, requestId, type: "plan" });

      return yield* receivePlan(connection, requestId);
    }).pipe(
      Effect.scoped,
      Effect.tapError((failure) =>
        leavesWorkerUsable(failure) ? Effect.void : RcRef.invalidate(worker)
      ),
      Effect.retry({ times: 1, while: neverReachedWorker })
    );

  const serve = Effect.fnUntraced(function* ({ answer, request }: Job) {
    const isAbandoned = yield* Deferred.isDone(answer);
    if (isAbandoned) {
      return;
    }

    yield* Deferred.into(calculate(request), answer);
  });

  yield* Queue.take(jobs).pipe(
    Effect.flatMap(serve),
    Effect.forever,
    Effect.forkScoped
  );

  const failLatest = (
    maybeJob: Option.Option<Job>,
    failure: PlanFailure.PlanFailure
  ) =>
    Effect.forEach(Option.toArray(maybeJob), ({ answer }) =>
      Deferred.fail(answer, failure)
    );

  yield* Effect.addFinalizer(() =>
    SynchronizedRef.updateEffect(
      latest,
      Effect.fnUntraced(function* (maybeJob) {
        yield* Queue.shutdown(jobs);
        yield* failLatest(maybeJob, new PlanFailure.WorkerUnavailable());

        return Option.none();
      })
    )
  );

  /** In one step: two calls at once must agree on which one is the latest. */
  const submit = (job: Job) =>
    SynchronizedRef.updateEffect(
      latest,
      Effect.fnUntraced(function* (maybePrevious) {
        yield* failLatest(maybePrevious, new PlanFailure.Superseded());
        const isAccepted = yield* Queue.offer(jobs, job);
        if (!isAccepted) {
          yield* Deferred.fail(job.answer, new PlanFailure.WorkerUnavailable());
        }

        return Option.some(job);
      })
    );

  const plan = Effect.fn("PlannerClient.plan")(function* (
    request: Planner.PlanRequest
  ) {
    const answer = yield* Deferred.make<
      Planner.Plan,
      PlanFailure.PlanFailure
    >();
    yield* submit({ answer, request });

    return yield* Effect.onInterrupt(Deferred.await(answer), () =>
      Deferred.interrupt(answer)
    );
  });

  return { plan };
});

export class PlannerClient extends Context.Service<
  PlannerClient,
  {
    /**
     * Only the latest request counts: an earlier one fails with `Superseded`.
     *
     * The search is synchronous, so nothing stops it once it starts. After an
     * interruption the worker finishes it, its answer is dropped, and only then
     * does it read the next request. One that was still waiting is never sent.
     */
    readonly plan: (
      request: Planner.PlanRequest
    ) => Effect.Effect<Planner.Plan, PlanFailure.PlanFailure>;
  }
>()("VampireSurvivorsGuide/PlannerClient") {
  /** The worker starts with the first request, and again after it fails. */
  static readonly layer = (catalog: Catalog.Catalog) =>
    Layer.effect(PlannerClient, make(catalog));
}
