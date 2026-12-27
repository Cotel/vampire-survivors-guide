import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";

import type { Planner } from "#contracts";

import { makePlannerClient } from "./client.ts";
import type { PlannerWorker } from "./client.ts";
import { entity, goal, makeCatalog, makeRequest } from "./fixture.ts";
import { makePlanner } from "./plan.ts";

const catalog = makeCatalog(
  [entity("character:antonio"), entity("stage:forest")],
  [goal("one", { run: {} })]
);

const request = makeRequest();

const plan = makePlanner(catalog)(request);

const makeFake = () => {
  const target = new EventTarget();
  const sent: Planner.WorkerRequest[] = [];
  const received: Planner.WorkerResponse[] = [];
  let terminated = false;
  let reject = false;
  const worker: PlannerWorker = {
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    postMessage: (message: Planner.WorkerRequest) => {
      if (reject) {
        throw new DOMException("Cannot clone", "DataCloneError");
      }
      sent.push(message);
    },
    terminate: () => {
      terminated = true;
    },
  };
  const emit = (data: unknown) =>
    target.dispatchEvent(new MessageEvent("message", { data }));
  const answer = (requestId: number) =>
    emit({ plan, requestId, type: "planned" });
  const open = makePlannerClient({
    catalog,
    listener: (response) => {
      received.push(response);
    },
    start: () => worker,
  });

  return {
    answer,
    emit,
    open,
    received,
    sent,
    target,
    terminated: () => terminated,
    reject: () => {
      reject = true;
    },
  };
};

describe("cliente del worker", () => {
  it.effect("informa si el navegador bloquea el worker", () =>
    Effect.gen(function* () {
      const open = makePlannerClient({
        catalog,
        listener: () => {
          assert.fail("Unexpected response");
        },
        start: () => {
          throw new DOMException("Blocked", "SecurityError");
        },
      });
      const error = yield* Effect.flip(open);

      assert.equal(error._tag, "WorkerUnavailable");
    })
  );

  it.effect("permite recalcular tras un fallo de una petición concreta", () =>
    Effect.gen(function* () {
      const fake = makeFake();
      const client = yield* fake.open;
      yield* client.plan(1, request);
      const failure: Planner.WorkerResponse = {
        type: "failed",
        requestId: 1,
        message: "Invalid request",
      };
      fake.emit(failure);
      yield* client.plan(2, request);
      fake.answer(2);

      assert.deepStrictEqual(fake.received, [
        failure,
        { type: "planned", requestId: 2, plan },
      ]);
    })
  );

  it.effect(
    "solo calcula la primera y la última petición e ignora duplicados",
    () =>
      Effect.gen(function* () {
        const fake = makeFake();
        const client = yield* fake.open;
        yield* client.plan(1, request);
        yield* client.plan(2, request);
        yield* client.plan(3, request);

        assert.deepStrictEqual(fake.sent, [
          { catalog, type: "load" },
          { request, requestId: 1, type: "plan" },
        ]);
        fake.answer(1);
        fake.answer(1);
        assert.deepStrictEqual(fake.sent[2], {
          request,
          requestId: 3,
          type: "plan",
        });
        assert.isEmpty(fake.received);
        fake.answer(3);
        fake.answer(3);
        assert.deepStrictEqual(fake.received, [
          { plan, requestId: 3, type: "planned" },
        ]);
      })
  );

  it.effect("rechaza un plan incompleto y avisa a la última petición", () =>
    Effect.gen(function* () {
      const fake = makeFake();
      const client = yield* fake.open;
      yield* client.plan(1, request);
      yield* client.plan(2, request);
      fake.emit({ type: "planned", requestId: 1, plan: {} });
      assert.deepInclude(fake.received[0], { requestId: 2, type: "failed" });
      assert.equal(
        (yield* Effect.flip(client.plan(3, request)))._tag,
        "WorkerUnavailable"
      );
    })
  );

  it.effect(
    "propaga fallos al enviar tanto la petición directa como la pendiente",
    () =>
      Effect.gen(function* () {
        const fake = makeFake();
        const client = yield* fake.open;
        yield* client.plan(1, request);
        yield* client.plan(2, request);
        fake.reject();
        fake.answer(1);
        assert.deepInclude(fake.received[0], { requestId: 2, type: "failed" });
        assert.equal(
          (yield* Effect.flip(client.plan(3, request)))._tag,
          "SendFailed"
        );
      })
  );

  it.effect("libera el worker si falla la carga inicial", () =>
    Effect.gen(function* () {
      const fake = makeFake();
      fake.reject();
      const error = yield* Effect.flip(Effect.scoped(fake.open));

      assert.equal(error._tag, "SendFailed");
      assert.isTrue(fake.terminated());
    })
  );

  it.effect("cierra el worker y descarta mensajes tardíos", () =>
    Effect.gen(function* () {
      const fake = makeFake();
      yield* Effect.scoped(
        Effect.gen(function* () {
          const client = yield* fake.open;
          yield* client.plan(1, request);
        })
      );

      fake.answer(1);
      assert.isTrue(fake.terminated());
      assert.isEmpty(fake.received);
    })
  );

  it.effect("un error del worker no deja peticiones pendientes", () =>
    Effect.gen(function* () {
      const fake = makeFake();
      const client = yield* fake.open;
      yield* client.plan(1, request);
      yield* client.plan(2, request);
      fake.target.dispatchEvent(new Event("error"));
      fake.answer(1);
      assert.lengthOf(fake.received, 1);
      assert.deepInclude(fake.received[0], { requestId: 2, type: "failed" });
    })
  );
});
