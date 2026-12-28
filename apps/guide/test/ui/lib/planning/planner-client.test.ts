import { assert, describe, it } from "@effect/vitest";
import { Array, Effect, Exit, Fiber, Layer, Queue, Scope } from "effect";

import { makePlanner } from "#planner";
import type { Planner } from "#planner/schema";
import * as PlanFailure from "#ui/lib/planning/plan-failure.ts";
import { PlannerClient } from "#ui/lib/planning/planner-client.ts";
import { PlannerWorker } from "#ui/lib/planning/planner-worker.ts";
import type * as Protocol from "#ui/lib/planning/protocol.ts";

import { catalog, request } from "./fixture.ts";

/** Requests that can be told apart in what the worker receives. */
const requestFor = (gold: number): Planner.PlanRequest => ({
  ...request,
  gold,
});

const plan = makePlanner(catalog)(request);

interface StartedWorker {
  readonly messages: Queue.Queue<unknown, PlanFailure.WorkerFailed>;
  readonly sent: Queue.Queue<Protocol.Request>;
  isStopped: boolean;
}

interface Faults {
  isBlocked: boolean;
  rejectsMessages: boolean;
}

const makeWorkers = () => {
  const started: StartedWorker[] = [];
  const faults: Faults = { isBlocked: false, rejectsMessages: false };
  let attempts = 0;

  const start = Effect.gen(function* () {
    attempts += 1;
    if (faults.isBlocked) {
      return yield* new PlanFailure.WorkerUnavailable();
    }

    const worker: StartedWorker = {
      isStopped: false,
      messages: yield* Queue.unbounded<unknown, PlanFailure.WorkerFailed>(),
      sent: yield* Queue.unbounded<Protocol.Request>(),
    };
    started.push(worker);
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        worker.isStopped = true;
      })
    );

    return {
      messages: worker.messages,
      send: (message: Protocol.Request) =>
        faults.rejectsMessages
          ? Effect.fail(new PlanFailure.SendFailed())
          : Effect.asVoid(Queue.offer(worker.sent, message)),
    };
  });

  return {
    attempts: () => attempts,
    faults,
    layer: PlannerClient.layer(catalog).pipe(
      Layer.provide(Layer.succeed(PlannerWorker, PlannerWorker.of({ start })))
    ),
    started,
  };
};

const workerAt = (started: readonly StartedWorker[], index: number) =>
  Effect.orDie(Effect.fromOption(Array.get(started, index)));

/** Waits for the next `plan` that reaches the worker. */
const nextPlan = Effect.fnUntraced(function* ({ sent }: StartedWorker) {
  const message = yield* Queue.take(sent).pipe(
    Effect.repeat({ until: ({ type }) => type === "plan" })
  );
  if (message.type !== "plan") {
    return assert.fail("Expected a plan request");
  }

  return message;
});

const answer = ({ messages }: StartedWorker, requestId: number) =>
  Queue.offer(messages, { plan, requestId, type: "planned" });

const ask = Effect.fnUntraced(function* (gold: number) {
  const client = yield* PlannerClient;

  return yield* Effect.forkChild(client.plan(requestFor(gold)), {
    startImmediately: true,
  });
});

/** Asks, and waits until the first worker has the request. */
const askFirst = Effect.fnUntraced(function* (
  started: readonly StartedWorker[]
) {
  const asked = yield* ask(1);
  yield* Effect.yieldNow.pipe(
    Effect.repeat({ until: () => Array.isReadonlyArrayNonEmpty(started) })
  );
  const worker = yield* workerAt(started, 0);
  const sent = yield* nextPlan(worker);

  return { asked, sent, worker };
});

const assertFailsWith = Effect.fnUntraced(function* (
  asked: Fiber.Fiber<Planner.Plan, PlanFailure.PlanFailure>,
  expected: PlanFailure.PlanFailure["_tag"]
) {
  const failure = yield* Effect.flip(Fiber.join(asked));

  assert.equal(failure._tag, expected);
});

const assertGives = Effect.fnUntraced(function* (
  asked: Fiber.Fiber<Planner.Plan, PlanFailure.PlanFailure>,
  expected: Planner.Plan
) {
  const received = yield* Fiber.join(asked);

  assert.deepStrictEqual(received, expected);
});

const assertNothingSent = Effect.fnUntraced(function* ({
  sent,
}: StartedWorker) {
  const pending = yield* Queue.size(sent);

  assert.equal(pending, 0);
});

/** The next request gets its plan from a second worker. */
const recovers = Effect.fnUntraced(function* (
  started: readonly StartedWorker[]
) {
  const asked = yield* ask(9);
  yield* Effect.yieldNow.pipe(
    Effect.repeat({ until: () => started.length === 2 })
  );
  const replacement = yield* workerAt(started, 1);
  const sent = yield* nextPlan(replacement);
  yield* answer(replacement, sent.requestId);

  yield* assertGives(asked, plan);
  assert.isTrue(started[0]?.isStopped);
  assert.isFalse(replacement.isStopped);
});

describe("cliente del planner", () => {
  it.effect("arranca el worker con la primera petición y da el plan", () => {
    const { layer, started } = makeWorkers();

    return Effect.gen(function* () {
      const client = yield* PlannerClient;
      assert.isEmpty(started);

      const asked = yield* Effect.forkChild(client.plan(requestFor(1)), {
        startImmediately: true,
      });
      yield* Effect.yieldNow.pipe(
        Effect.repeat({ until: () => Array.isReadonlyArrayNonEmpty(started) })
      );
      const worker = yield* workerAt(started, 0);
      const loaded = yield* Queue.take(worker.sent);
      const sent = yield* nextPlan(worker);
      yield* answer(worker, sent.requestId);

      assert.deepStrictEqual(loaded, { catalog, type: "load" });
      assert.deepStrictEqual(sent.request, requestFor(1));
      yield* assertGives(asked, plan);
    }).pipe(Effect.provide(layer));
  });

  it.effect(
    "solo calcula la primera y la última petición, y solo da la última",
    () => {
      const { layer, started } = makeWorkers();

      return Effect.gen(function* () {
        const { asked: first, sent, worker } = yield* askFirst(started);
        const second = yield* ask(2);
        const third = yield* ask(3);

        yield* assertFailsWith(first, "Superseded");
        yield* assertFailsWith(second, "Superseded");
        yield* assertNothingSent(worker);

        yield* answer(worker, sent.requestId);
        const last = yield* nextPlan(worker);
        assert.deepStrictEqual(last.request, requestFor(3));

        const latestPlan = { ...plan, catalogVersion: "latest" };
        yield* answer(worker, sent.requestId);
        yield* Queue.offer(worker.messages, {
          plan: latestPlan,
          requestId: last.requestId,
          type: "planned",
        });
        yield* assertGives(third, latestPlan);
        assert.lengthOf(started, 1);
      }).pipe(Effect.provide(layer));
    }
  );

  it.effect("un cálculo fallido no obliga a arrancar otro worker", () => {
    const { layer, started } = makeWorkers();

    return Effect.gen(function* () {
      const { asked, sent, worker } = yield* askFirst(started);
      yield* Queue.offer(worker.messages, {
        message: "Could not calculate plan",
        requestId: sent.requestId,
        type: "failed",
      });
      yield* assertFailsWith(asked, "CalculationFailed");

      const again = yield* ask(2);
      const next = yield* nextPlan(worker);
      yield* answer(worker, next.requestId);

      yield* assertGives(again, plan);
      assert.lengthOf(started, 1);
    }).pipe(Effect.provide(layer));
  });

  it.effect(
    "si el worker cae, avisa a la última y arranca otro después",
    () => {
      const { layer, started } = makeWorkers();

      return Effect.gen(function* () {
        const { asked, worker } = yield* askFirst(started);
        yield* Queue.fail(worker.messages, new PlanFailure.WorkerFailed());

        yield* assertFailsWith(asked, "WorkerFailed");
        assert.lengthOf(started, 1);
        yield* recovers(started);
      }).pipe(Effect.provide(layer));
    }
  );

  it.effect("si cayó mientras nadie esperaba, el siguiente no lo nota", () => {
    const { layer, started } = makeWorkers();

    return Effect.gen(function* () {
      const { asked, sent, worker } = yield* askFirst(started);
      yield* answer(worker, sent.requestId);
      yield* Fiber.join(asked);
      yield* Queue.fail(worker.messages, new PlanFailure.WorkerFailed());

      yield* recovers(started);
    }).pipe(Effect.provide(layer));
  });

  it.effect.each([
    {
      expected: "InvalidResponse",
      response: { plan: {}, requestId: 1, type: "planned" },
    },
    {
      expected: "WorkerFailed",
      response: {
        message: "Invalid planner request",
        requestId: null,
        type: "failed",
      },
    },
  ] as const)(
    "una respuesta que no sirve acaba en $expected y cambia de worker",
    ({ expected, response }) => {
      const { layer, started } = makeWorkers();

      return Effect.gen(function* () {
        const { asked, worker } = yield* askFirst(started);
        yield* Queue.offer(worker.messages, response);

        yield* assertFailsWith(asked, expected);
        yield* recovers(started);
      }).pipe(Effect.provide(layer));
    }
  );

  it.effect("si el navegador bloquea el worker, lo intenta dos veces", () => {
    const { attempts, faults, layer } = makeWorkers();
    faults.isBlocked = true;

    return Effect.gen(function* () {
      const asked = yield* ask(1);

      yield* assertFailsWith(asked, "WorkerUnavailable");
      assert.equal(attempts(), 2);
    }).pipe(Effect.provide(layer));
  });

  it.effect("si no puede enviar, cierra los workers que probó", () => {
    const { faults, layer, started } = makeWorkers();
    faults.rejectsMessages = true;

    return Effect.gen(function* () {
      const asked = yield* ask(1);

      yield* assertFailsWith(asked, "SendFailed");
      assert.deepStrictEqual(
        Array.map(started, ({ isStopped }) => isStopped),
        [true, true]
      );
    }).pipe(Effect.provide(layer));
  });

  it.effect(
    "al interrumpir, espera a que el worker acabe y descarta su respuesta",
    () => {
      const { layer, started } = makeWorkers();

      return Effect.gen(function* () {
        const { asked, sent, worker } = yield* askFirst(started);
        yield* Fiber.interrupt(asked);
        const abandoned = yield* ask(2);
        yield* Fiber.interrupt(abandoned);
        yield* assertNothingSent(worker);

        yield* answer(worker, sent.requestId);
        const wanted = yield* ask(3);
        const next = yield* nextPlan(worker);
        assert.deepStrictEqual(next.request, requestFor(3));
        yield* answer(worker, next.requestId);

        yield* assertGives(wanted, plan);
        assert.isFalse(worker.isStopped);
      }).pipe(Effect.provide(layer));
    }
  );

  it.effect("al cerrarse termina el worker y no deja a nadie esperando", () => {
    const { layer, started } = makeWorkers();

    return Effect.gen(function* () {
      const scope = yield* Scope.make();
      const context = yield* Layer.buildWithScope(layer, scope);

      yield* Effect.gen(function* () {
        const { asked, worker } = yield* askFirst(started);
        yield* Scope.close(scope, Exit.void);

        yield* assertFailsWith(asked, "WorkerUnavailable");
        assert.isTrue(worker.isStopped);

        const late = yield* ask(2);
        yield* assertFailsWith(late, "WorkerUnavailable");
        assert.lengthOf(started, 1);
      }).pipe(Effect.provide(context));
    });
  });
});
