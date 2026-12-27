import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";

import { entity, goal, makeCatalog, makeRequest } from "./fixture.ts";
import { makeHandler } from "./handler.ts";

const catalog = makeCatalog(
  [entity("character:antonio"), entity("stage:forest")],
  [goal("one", { run: {} })]
);
const ask = { request: makeRequest(), requestId: 7, type: "plan" };

describe("mensajes del worker", () => {
  it.effect("responde con el plan después de cargar el catálogo", () =>
    Effect.gen(function* () {
      const handle = makeHandler();

      const loaded = yield* handle({ catalog, type: "load" });
      assert.isNull(loaded);
      const response = yield* handle(ask);
      if (response?.type !== "planned") {
        assert.fail("Expected a plan");
      }
      assert.equal(response.plan.next, "run");
      assert.equal(response.plan.run?.goals[0]?.id, "achievement:one");
      assert.deepInclude(response, {
        requestId: 7,
        type: "planned",
      });
    })
  );

  it.effect("avisa si falta el catálogo o el mensaje no es válido", () =>
    Effect.gen(function* () {
      const handle = makeHandler();

      const unloaded = yield* handle(ask);
      const invalid = yield* handle({ type: "other" });

      assert.deepInclude(unloaded, { requestId: 7, type: "failed" });
      assert.deepInclude(invalid, {
        requestId: null,
        type: "failed",
      });
    })
  );
});
