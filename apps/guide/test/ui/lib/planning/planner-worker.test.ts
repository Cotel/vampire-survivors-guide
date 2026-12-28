import { assert, describe, it } from "@effect/vitest";
import { Effect, Queue } from "effect";
import { vi } from "vitest";

import { PlannerWorker } from "#ui/lib/planning/planner-worker.ts";
import type * as Protocol from "#ui/lib/planning/protocol.ts";

import { catalog } from "./fixture.ts";

const load: Protocol.Request = { catalog, type: "load" };

class FakeWorker extends EventTarget {
  isTerminated = false;
  readonly postMessage = vi.fn<(message: unknown) => void>();

  terminate() {
    this.isTerminated = true;
  }
}

/** Makes `new Worker()` do this for the rest of the test. */
const stubWorker = (construct: () => FakeWorker) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      vi.stubGlobal("Worker", vi.fn(construct));
    }),
    () =>
      Effect.sync(() => {
        vi.unstubAllGlobals();
      })
  );

const startWith = Effect.fnUntraced(function* (worker: FakeWorker) {
  // oxlint-disable-next-line prefer-arrow-callback -- `new` needs a function.
  yield* stubWorker(function construct() {
    return worker;
  });
  const { start } = yield* PlannerWorker;

  return yield* start;
});

describe("worker del navegador", () => {
  it.effect("pasa los mensajes y termina el worker al cerrar", () =>
    Effect.gen(function* () {
      const worker = new FakeWorker();
      yield* Effect.scoped(
        Effect.gen(function* () {
          const { messages, send } = yield* startWith(worker);
          yield* send(load);
          worker.dispatchEvent(new MessageEvent("message", { data: "hello" }));
          const received = yield* Queue.take(messages);

          assert.equal(received, "hello");
          assert.deepStrictEqual(worker.postMessage.mock.calls[0]?.[0], load);
          assert.isFalse(worker.isTerminated);
        })
      );

      assert.isTrue(worker.isTerminated);
    }).pipe(Effect.provide(PlannerWorker.layerBrowser))
  );

  it.effect.each(["error", "messageerror"])(
    "un evento %s deja de esperar respuestas",
    (event) =>
      Effect.gen(function* () {
        const worker = new FakeWorker();
        const { messages } = yield* startWith(worker);
        worker.dispatchEvent(new Event(event));
        const failure = yield* Queue.take(messages).pipe(
          Effect.asVoid,
          Effect.flip
        );

        assert.equal(failure._tag, "WorkerFailed");
      }).pipe(Effect.provide(PlannerWorker.layerBrowser))
  );

  it.effect("informa si el navegador bloquea el worker", () =>
    Effect.gen(function* () {
      // oxlint-disable-next-line prefer-arrow-callback -- `new` needs a function.
      yield* stubWorker(function construct() {
        throw new DOMException("Blocked", "SecurityError");
      });
      const { start } = yield* PlannerWorker;
      const failure = yield* Effect.flip(start);

      assert.equal(failure._tag, "WorkerUnavailable");
    }).pipe(Effect.provide(PlannerWorker.layerBrowser))
  );

  it.effect("informa si un mensaje no se puede enviar", () =>
    Effect.gen(function* () {
      const worker = new FakeWorker();
      worker.postMessage.mockImplementation(() => {
        throw new DOMException("Cannot clone", "DataCloneError");
      });
      const { send } = yield* startWith(worker);
      const failure = yield* Effect.flip(send(load));

      assert.equal(failure._tag, "SendFailed");
    }).pipe(Effect.provide(PlannerWorker.layerBrowser))
  );
});
