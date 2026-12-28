import { assert, describe, it } from "@effect/vitest";
import { Array, Effect, Schema } from "effect";
import { AsyncResult, AtomRegistry } from "effect/reactivity";
import { vi } from "vitest";

import { Catalog } from "#catalog";
import { catalogAtom } from "#ui/stores/catalog.ts";

const catalog: Catalog.Catalog = {
  bindings: [],
  builds: [],
  catalogVersion: "test",
  entities: [],
  gameVersion: "test",
  gaps: [],
  objectives: [],
  packs: [],
  platform: "steam",
  ratings: [],
  recipes: [],
  schemaVersion: 1,
  sources: [],
};

const complete = () =>
  new Response(
    Schema.encodeSync(Schema.fromJsonString(Catalog.Catalog))(catalog)
  );
const missing = () => new Response("Not found", { status: 404 });
const incompatible = () => new Response('{"schemaVersion":0}');
const notJson = () => new Response("<!doctype html>");
const unavailable = () => new Response("", { status: 503 });
const unreachable = () => {
  throw new TypeError("Failed to fetch");
};
const cutShort = () =>
  new Response(
    new ReadableStream({
      start: (controller) => {
        controller.error(new TypeError("network error"));
      },
    })
  );

/** Gives the answers in order, and the last one from then on. */
const open = (answers: Array.NonEmptyReadonlyArray<() => Response>) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const pending = [...answers];
      const last = Array.lastNonEmpty(answers);
      const fetch = vi.fn<() => Promise<Response>>(async () => {
        const answer = pending.shift() ?? last;

        return await Promise.resolve(answer());
      });
      vi.useFakeTimers();
      vi.stubGlobal("fetch", fetch);
      vi.stubGlobal("window", { location: { origin: "http://127.0.0.1:1" } });
      const registry = AtomRegistry.make();
      registry.mount(catalogAtom);

      return {
        fetch,
        /** Longer than every retry the app makes on its own. */
        settle: Effect.promise(async () => {
          await vi.advanceTimersByTimeAsync(20_000);

          return registry.get(catalogAtom);
        }),
        refresh: Effect.sync(() => {
          registry.refresh(catalogAtom);
        }),
        registry,
      };
    }),
    ({ registry }) =>
      Effect.sync(() => {
        registry.dispose();
        vi.unstubAllGlobals();
        vi.useRealTimers();
      })
  );

describe("descarga del catálogo", () => {
  it.effect.each([
    ["un 404", missing],
    ["un catálogo incompatible", incompatible],
    ["algo que no es JSON", notJson],
  ] as const)("no repite %s", ([, answer]) =>
    Effect.gen(function* () {
      const page = yield* open([answer]);
      const result = yield* page.settle;

      assert.isTrue(AsyncResult.isFailure(result));
      assert.strictEqual(page.fetch.mock.calls.length, 1);
    })
  );

  it.effect.each([
    ["el servidor no está disponible", unavailable],
    ["no hay conexión", unreachable],
    ["la respuesta llega cortada", cutShort],
  ] as const)("lo pide otra vez si %s", ([, answer]) =>
    Effect.gen(function* () {
      const page = yield* open([answer, complete]);
      const result = yield* page.settle;

      assert.deepStrictEqual(AsyncResult.getOrThrow(result), catalog);
      assert.strictEqual(page.fetch.mock.calls.length, 2);
    })
  );

  it.effect("se rinde si la respuesta llega siempre cortada", () =>
    Effect.gen(function* () {
      const page = yield* open([cutShort]);
      const result = yield* page.settle;

      assert.isTrue(AsyncResult.isFailure(result));
      assert.strictEqual(page.fetch.mock.calls.length, 4);
    })
  );

  it.effect("tras un fallo se puede cargar de nuevo a mano", () =>
    Effect.gen(function* () {
      const page = yield* open([missing, complete]);
      yield* page.settle;
      yield* page.refresh;
      const result = yield* page.settle;

      assert.deepStrictEqual(AsyncResult.getOrThrow(result), catalog);
      assert.strictEqual(page.fetch.mock.calls.length, 2);
    })
  );
});
