import { Array, Option, Record, Schema } from "effect";
import { describe, expect, it } from "vitest";

import { Catalog } from "#contracts";
import type { Planner } from "#contracts";
import catalogJson from "#data/catalog.json" with { type: "json" };
import { makePlanner } from "#planner";

const real = Schema.decodeUnknownSync(Catalog.Catalog)(catalogJson);

/** Always possible, whatever the character and the stage. */
const sure: Catalog.Objective = {
  facets: ["achievement"],
  grants: [],
  id: "achievement:sure",
  luck: "none",
  name: "sure",
  order: 0,
  pack: "base",
  requires: { _tag: "all", of: [] },
  reveals: [],
  run: {},
  sources: ["test"],
  spoiler: false,
  steps: [],
  trigger: "",
  verification: { gaps: [], status: "verified" },
};
const catalog: Catalog.Catalog = {
  ...real,
  objectives: [...real.objectives, sure],
};

const cumulative = Array.flatMap(real.objectives, (objective) =>
  objective.run?.cumulative === undefined
    ? []
    : [{ cumulative: objective.run.cumulative, objective }]
);
const uncertain = Array.map(
  Array.filter(cumulative, (entry) => entry.cumulative.oneRun !== true),
  ({ objective }) => objective.id
);

/** Everything is done except `pending`, so nothing else can hide it. */
const request = (
  pending: readonly string[],
  remaining: Readonly<Record<string, number>> = {}
): Planner.PlanRequest => ({
  dlcs: Array.map(real.packs, ({ id }) => id),
  marks: Record.fromEntries(
    Array.map(
      Array.filter(
        [...catalog.objectives, ...catalog.entities],
        ({ id }) => !pending.includes(id)
      ),
      ({ id }) => [id, { sources: ["manual"], status: "confirmed" }] as const
    )
  ),
  remaining,
  skippedQuestions: [],
  vetoes: { characters: [], items: [], stages: [] },
});

const goalsOf = ({ run }: Planner.Plan) =>
  Array.map(run?.goals ?? [], ({ id }) => id);

/** The run goes where this goal can advance, with someone who can do it. */
const fits = (id: string, { run }: Planner.Plan) =>
  Array.some(
    cumulative,
    ({ objective }) =>
      objective.id === id &&
      run !== null &&
      (objective.run?.stages?.includes(run.stage) ?? true) &&
      (objective.run?.characters?.includes(run.character) ?? true)
  );

describe("acumulados del catálogo real", () => {
  const plan = makePlanner(catalog);

  it("hay acumulados que comprobar", () => {
    expect(Array.isReadonlyArrayNonEmpty(uncertain)).toBeTruthy();
  });

  it.each(uncertain)("%s no se promete sin contador o sin evidencia", (id) => {
    const withoutCounter = plan(request([id, sure.id]));
    const withoutEvidence = plan(request([id, sure.id], { [id]: 1 }));

    expect(goalsOf(withoutCounter)).toStrictEqual([sure.id]);
    expect(withoutCounter.run?.extras).toStrictEqual(
      fits(id, withoutCounter) ? [{ id, reason: "progress" }] : []
    );
    expect(goalsOf(withoutEvidence)).toStrictEqual([sure.id]);
  });

  it.each(uncertain)("%s a solas es una run para avanzar", (id) => {
    expect(plan(request([id])).run?.kind).toBe("progress");
  });

  it("no promete un enemigo concreto sin decir dónde sale", () => {
    const promised = Array.filter(
      cumulative,
      ({ cumulative: { metric, oneRun, perRun, subject }, objective }) =>
        metric === "defeat" &&
        subject !== undefined &&
        (oneRun === true || perRun !== undefined) &&
        Array.isReadonlyArrayEmpty(objective.run?.stages ?? [])
    );

    expect(Array.map(promised, ({ objective }) => objective.id)).toStrictEqual(
      []
    );
  });

  it("con contador y evidencia lo promete en uno de sus escenarios", () => {
    const id = "achievement:Defeat3000Skeletons";
    const skeletons = Option.getOrThrow(
      Array.findFirst(cumulative, ({ objective }) => objective.id === id)
    );
    const planWithEvidence = makePlanner({
      ...real,
      objectives: [
        ...Array.filter(real.objectives, (objective) => objective.id !== id),
        sure,
        {
          ...skeletons.objective,
          run: {
            ...skeletons.objective.run,
            cumulative: { ...skeletons.cumulative, perRun: 500 },
          },
        },
      ],
    });
    const enough = planWithEvidence(request([id, sure.id], { [id]: 500 }));
    const tooMany = planWithEvidence(request([id, sure.id], { [id]: 501 }));

    expect(goalsOf(enough)).toContain(id);
    expect(skeletons.objective.run?.stages).toContain(enough.run?.stage);
    expect(goalsOf(tooMany)).toStrictEqual([sure.id]);
  });
});

const partial = Array.filter(
  real.objectives,
  ({ verification }) => verification.status === "partial"
);

describe("objetivos del catálogo real con lagunas", () => {
  const plan = makePlanner(catalog);

  it("cada uno explica qué falta por saber", () => {
    const silent = Array.filter(partial, ({ verification }) =>
      Array.isReadonlyArrayEmpty(verification.gaps)
    );

    expect(Array.isReadonlyArrayNonEmpty(partial)).toBeTruthy();
    expect(silent).toStrictEqual([]);
  });

  it.each(Array.map(partial, ({ id }) => id))(
    "%s no se promete, pero tampoco se da por hecho",
    (id) => {
      const alone = plan(request([id]));

      expect(goalsOf(plan(request([id, sure.id])))).toStrictEqual([sure.id]);
      expect(alone.next).not.toBe("complete");
      expect(alone.run?.kind).not.toBe("complete");
      expect([
        ...goalsOf(alone),
        ...Array.map(alone.menu, (action) => action.goal),
        ...Array.map(alone.blockers, (blocker) => blocker.goal),
      ]).toContain(id);
    }
  );
});
