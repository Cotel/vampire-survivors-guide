import type { Catalog } from "#catalog";

import type * as Planner from "../src/Planner.ts";

/** Small catalogs for tests: only what each test cares about. */

type Objective = Catalog.Objective;

const kindOf = (id: string) => id.slice(0, id.indexOf(":"));

export const entity = (
  id: string,
  fields: Partial<Catalog.Entity> = {}
): Catalog.Entity => ({
  id,
  initial: true,
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- ids are `<kind>:<slug>`
  kind: kindOf(id) as Catalog.EntityKind,
  name: id,
  pack: "base",
  sources: [],
  ...fields,
});

export const goal = (
  slug: string,
  fields: Partial<Objective> = {}
): Objective => ({
  facets: ["achievement"],
  grants: [],
  id: `achievement:${slug}`,
  luck: "none",
  name: slug,
  order: 0,
  pack: "base",
  requires: { _tag: "all", of: [] },
  reveals: [],
  sources: ["test"],
  spoiler: false,
  steps: [],
  trigger: "",
  verification: { gaps: [], status: "verified" },
  ...fields,
});

export const needs = (...ids: readonly string[]): Catalog.Requirement => ({
  _tag: "all",
  of: ids.map((id) =>
    /^(?:achievement|collection|purchase|secret):/u.test(id)
      ? { _tag: "objective", id }
      : { _tag: "entity", id }
  ),
});

export const makeCatalog = (
  entities: readonly Catalog.Entity[],
  objectives: readonly Objective[],
  fields: Partial<Catalog.Catalog> = {}
): Catalog.Catalog => ({
  bindings: [],
  builds: [],
  catalogVersion: "test",
  entities,
  gameVersion: "test",
  gaps: [],
  objectives: objectives.map((objective, order) => ({ ...objective, order })),
  packs: [],
  platform: "steam",
  ratings: [],
  recipes: [],
  schemaVersion: 1,
  sources: [],
  ...fields,
});

export const makeRequest = (
  confirmed: readonly string[] = [],
  fields: Partial<Planner.PlanRequest> = {}
): Planner.PlanRequest => ({
  dlcs: [],
  marks: Object.fromEntries(
    confirmed.map((id) => [id, { status: "confirmed" as const }])
  ),
  skippedQuestions: [],
  vetoes: { characters: [], items: [], stages: [] },
  ...fields,
});

/** Repeatable random numbers (Lehmer generator). */
export const makeRandom = (seed: number) => {
  let state = seed + 1;
  const draw = () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
  // The first numbers of nearby seeds look alike.
  for (let skipped = 0; skipped < 10; skipped += 1) {
    draw();
  }
  const below = (limit: number) => Math.floor(draw() * limit);
  const some = <Item>(items: readonly Item[], count: number) =>
    items
      .map((item) => ({ item, order: draw() }))
      .toSorted((left, right) => left.order - right.order)
      .slice(0, count)
      .map(({ item }) => item);
  return { below, chance: (odds: number) => draw() < odds, some };
};
