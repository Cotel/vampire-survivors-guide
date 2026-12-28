import { Array, Option } from "effect";
import { describe, expect, it } from "vitest";

import type { Catalog } from "#catalog";
import type { Planner } from "#planner/schema";
import * as Pending from "#ui/utils/pending.ts";

const objective = (
  id: string,
  { gaps = [], spoiler = false }: { gaps?: string[]; spoiler?: boolean } = {}
): Catalog.Objective => ({
  facets: ["secret"],
  grants: [],
  id,
  luck: "none",
  name: id,
  order: 0,
  pack: "base",
  requires: { _tag: "all", of: [] },
  reveals: [],
  sources: ["test"],
  spoiler,
  steps: [],
  trigger: "",
  verification: {
    gaps,
    status: Array.isReadonlyArrayNonEmpty(gaps) ? "partial" : "verified",
  },
});

const gaps = ["Falta un dato."];
const catalog = {
  objectives: [
    objective("secret:in-run", { gaps, spoiler: true }),
    objective("secret:extra", { gaps, spoiler: true }),
    objective("secret:later", { gaps, spoiler: true }),
    objective("purchase:menu", { gaps }),
    objective("achievement:known"),
    objective("achievement:done", { gaps }),
  ],
};
const run: Planner.Run = {
  arcanas: [],
  character: "character:arca",
  exitMinute: 30,
  extras: [{ id: "secret:extra", reason: "partial" }],
  goals: [{ after: [], id: "secret:in-run", minute: null }],
  kind: "partial",
  modes: [],
  openEnded: true,
  opens: [],
  passives: [],
  stage: "stage:library",
  weapons: [],
};
const plan: Pick<Planner.Plan, "blockers" | "menu" | "run"> = {
  blockers: [
    { goal: "secret:extra", reason: "later" },
    { goal: "secret:later", reason: "later" },
    { goal: "achievement:known", reason: "later" },
  ],
  menu: [{ confirmGold: false, goal: "purchase:menu", opens: [] }],
  run,
};

describe("pendientes con lagunas", () => {
  it("salen todos una vez, estén en la run, en el menú o bloqueados", () => {
    const ids = Array.map(
      Pending.withGaps(catalog, plan),
      (goal) => goal.objective.id
    );

    expect(ids).toStrictEqual([
      "secret:in-run",
      "secret:extra",
      "secret:later",
      "purchase:menu",
    ]);
  });

  it("solo oculta los secretos que la run no incluye", () => {
    const hidden = Array.map(
      Array.filter(Pending.withGaps(catalog, plan), ({ isHidden }) => isHidden),
      (goal) => goal.objective.id
    );

    expect(hidden).toStrictEqual(["secret:later"]);
  });

  it("no inventa un objetivo que el catálogo no tiene", () => {
    const maybeGoal = Pending.findPendingGoal(catalog, plan, "secret:gone");

    expect(Option.isNone(maybeGoal)).toBeTruthy();
  });
});
