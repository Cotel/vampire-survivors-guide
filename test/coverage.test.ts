import { Array, Record, Schema } from "effect";
import { describe, expect, it } from "vitest";

import { Catalog } from "#contracts";
import type { Planner } from "#contracts";
import catalogJson from "#data/catalog.json" with { type: "json" };
import { coverageOf, makePlanner } from "#planner";

const catalog = Schema.decodeUnknownSync(Catalog.Catalog)(catalogJson);
const plan = makePlanner(catalog);

const DLCS = Array.filter(
  Array.map(catalog.packs, ({ id }) => id),
  (id) => id !== "base"
);
/** Every set of DLCs, from none to all. */
const everySet = Array.reduce(
  DLCS,
  [[]] as readonly (readonly Catalog.PackId[])[],
  (sets, dlc) => [...sets, ...Array.map(sets, (set) => [...set, dlc])]
);
const nameOf = (dlcs: readonly string[]) =>
  Array.match(dlcs, {
    onEmpty: () => "solo el juego base",
    onNonEmpty: Array.join(" + "),
  });

/** Asks for a weapon of another DLC: the only goal that does. */
const CROSS = "collection:weapon-road-to-heaven";
const needsMoonspell = (dlcs: readonly string[]) =>
  dlcs.includes("bloodmoon") && !dlcs.includes("moonspell");

const isOwned = (dlcs: readonly string[], pack: string) =>
  pack === "base" || dlcs.includes(pack);
const goalsOf = (dlcs: readonly string[]) =>
  Array.filter(catalog.objectives, ({ pack }) => isOwned(dlcs, pack));

/** Everything these DLCs have is done, except `pending`. */
const allBut = (dlcs: readonly string[], pending: readonly string[]) =>
  Record.fromEntries(
    Array.map(
      Array.filter(
        [...goalsOf(dlcs), ...catalog.entities],
        ({ id, pack }) => isOwned(dlcs, pack) && !pending.includes(id)
      ),
      ({ id }) => [id, { status: "confirmed" }] as const
    )
  );
const planFor = (
  dlcs: readonly string[],
  marks: Planner.PlanRequest["marks"] = {}
) =>
  plan({
    dlcs,
    marks,
    skippedQuestions: [],
    vetoes: { characters: [], items: [], stages: [] },
  });

describe("dependencias entre DLC", () => {
  it("prueba las 256 combinaciones", () => {
    expect(everySet).toHaveLength(256);
  });

  it.each(Array.map(everySet, (dlcs) => [nameOf(dlcs), dlcs] as const))(
    "solo bloquea lo que pide otro DLC: %s",
    (_, dlcs) => {
      const { attempt, blocked, verified } = coverageOf(catalog, dlcs);

      expect(blocked).toStrictEqual(needsMoonspell(dlcs) ? [CROSS] : []);
      expect(attempt.length + verified.length + blocked.length).toBe(
        goalsOf(dlcs).length
      );
    }
  );

  it("Bloodmoon sin Moonspell no llega al 100 % y dice qué falta", () => {
    const dlcs = ["bloodmoon"];
    const total = goalsOf(dlcs).length;
    const { blockers, next, progress } = planFor(dlcs, allBut(dlcs, [CROSS]));

    expect(next).toBe("blocked");
    expect(progress.unique).toStrictEqual({ done: total - 1, total });
    expect(progress.certified).toBeFalsy();
    expect(blockers).toStrictEqual([
      { fact: "weapon:108-bocce", goal: CROSS, reason: "dlc" },
    ]);
  });

  it("con Moonspell ese mismo objetivo tiene run", () => {
    const dlcs = ["bloodmoon", "moonspell"];
    const { run } = planFor(dlcs, allBut(dlcs, [CROSS]));

    expect(Array.map(run?.goals ?? [], ({ id }) => id)).toStrictEqual([CROSS]);
  });
});

describe("un perfil nuevo", () => {
  it.each(
    Array.map([[], ...Array.map(DLCS, (id) => [id]), DLCS], (dlcs) => [
      nameOf(dlcs),
      dlcs,
    ])
  )("no pierde de vista ningún pendiente: %s", (_, dlcs) => {
    const { blockers, menu, progress, run } = planFor(dlcs);
    const goals = goalsOf(dlcs);
    const explained = new Set([
      ...Array.map(blockers, ({ goal }) => goal),
      ...Array.map(menu, ({ goal }) => goal),
      ...Array.map(run?.goals ?? [], ({ id }) => id),
    ]);

    expect(explained).toStrictEqual(new Set(Array.map(goals, ({ id }) => id)));
    expect(progress.unique).toStrictEqual({ done: 0, total: goals.length });
  });

  const survivals = Array.filter(
    catalog.objectives,
    ({ run }) => (run?.minMinute ?? 0) === 31
  );

  it("hay objetivos de llegar al minuto 31", () => {
    expect(Array.isReadonlyArrayNonEmpty(survivals)).toBeTruthy();
  });

  it.each(Array.map(survivals, (goal) => [goal.id, goal] as const))(
    "%s se puede alcanzar, y solo se promete si está verificado",
    (id, { run, verification }) => {
      const alone = planFor([], allBut([], [id]));

      expect(coverageOf(catalog, []).blocked).not.toContain(id);
      expect(alone.run).toMatchObject({
        exitMinute: 31,
        goals: [{ id }],
        kind: verification.status === "verified" ? "complete" : "partial",
      });
      expect(run?.stages).toContain(alone.run?.stage);
    }
  );

  it("su primera run solo promete objetivos verificados", () => {
    const { run } = planFor([]);
    const { verified } = coverageOf(catalog, []);

    expect(run?.kind).toBe("complete");

    for (const { id } of run?.goals ?? []) {
      expect(verified).toContain(id);
    }
  });
});
