import { describe, expect, it } from "vitest";

import { entity, goal, makeCatalog, makeRequest } from "./fixture.ts";
import { makeHandler } from "./handler.ts";

const catalog = makeCatalog(
  [entity("character:antonio"), entity("stage:forest")],
  [goal("one", { run: {} })]
);
const ask = { request: makeRequest(), requestId: 7, type: "plan" };

describe("mensajes del worker", () => {
  it("responde con el plan después de cargar el catálogo", () => {
    const handle = makeHandler();

    expect(handle({ catalog, type: "load" })).toBeNull();
    expect(handle(ask)).toMatchObject({
      plan: { next: "run", run: { goals: [{ id: "achievement:one" }] } },
      requestId: 7,
      type: "planned",
    });
  });

  it("avisa si falta el catálogo o el mensaje no es válido", () => {
    const handle = makeHandler();

    expect(handle(ask)).toMatchObject({ requestId: 7, type: "failed" });
    expect(handle({ type: "other" })).toMatchObject({
      requestId: null,
      type: "failed",
    });
  });
});
