import { assert, describe, it } from "@effect/vitest";
import { Effect, Option } from "effect";

import { makePlanner } from "#planner";

import { makeHandler } from "../../../src/ui/planning/handler.ts";
import { catalog, request } from "./fixture.ts";

const ask = { request, requestId: 7, type: "plan" };

describe("mensajes del worker", () => {
  it.effect("responde con el plan después de cargar el catálogo", () =>
    Effect.gen(function* () {
      const handle = yield* makeHandler;
      const loaded = yield* handle({ catalog, type: "load" });
      const response = yield* handle(ask);

      assert.deepStrictEqual(loaded, Option.none());
      assert.deepStrictEqual(
        response,
        Option.some({
          plan: makePlanner(catalog)(request),
          requestId: 7,
          type: "planned" as const,
        })
      );
    })
  );

  it.effect("avisa si falta el catálogo o el mensaje no es válido", () =>
    Effect.gen(function* () {
      const handle = yield* makeHandler;
      const unloaded = yield* Effect.map(handle(ask), Option.getOrNull);
      const invalid = yield* Effect.map(
        handle({ type: "other" }),
        Option.getOrNull
      );

      assert.deepInclude(unloaded, { requestId: 7, type: "failed" });
      assert.deepInclude(invalid, { requestId: null, type: "failed" });
    })
  );
});
