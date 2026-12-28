import { Record } from "effect";
import { describe, expect, it } from "vitest";

import type { Catalog } from "#catalog";

import { makePlanner } from "../src/plan.ts";
import type * as Planner from "../src/Planner.ts";
import {
  entity,
  goal,
  makeCatalog,
  makeRandom,
  makeRequest,
} from "./fixture.ts";

/**
 * Compares the planner with an oracle that tries every character, stage and set
 * of goals. The oracle reads the catalog on its own: it shares no code with the
 * planner, so a wrong rule or a bad cut in the search shows up as a difference.
 */

const range = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, index) => `${prefix}:${index}`);

const makeCase = (seed: number): Catalog.Catalog => {
  const random = makeRandom(seed);
  const weapons = range("weapon", 11);
  const passives = range("passive", 9);
  const arcanas = range("arcana", 3);
  const characters = range("character", 3);
  const stages = range("stage", 3);
  const locked = new Set([
    ...random.some(weapons, 2),
    ...random.some(passives, 1),
    ...random.some(characters, 1),
    ...random.some(stages, 1),
  ]);
  const evolved = range("weapon", 14).slice(11);
  const lockedIds = [...locked];
  const maybe = <Value>(odds: number, value: () => Value) =>
    random.chance(odds) ? value() : undefined;

  const objectives = Array.from({ length: 7 }, (_, index) => {
    const picked = {
      arcanas: maybe(0.25, () => random.some(arcanas, 1)),
      characters: maybe(0.3, () =>
        random.some(characters, 1 + random.below(2))
      ),
      evolve: maybe(0.3, () => random.some(evolved, 1)),
      exclusive: maybe(0.08, () => true),
      items: maybe(0.8, () =>
        [
          ...random.some(weapons, random.below(4)),
          ...random.some(passives, random.below(4)),
        ].map((item) => ({ item, level: 1 }))
      ),
      maxWeapons: maybe(0.15, () => 1 + random.below(5)),
      minMinute: maybe(0.7, () => 5 * (1 + random.below(6))),
      modes: maybe(0.15, () => [
        random.chance(0.5)
          ? ("random-level-ups" as const)
          : ("endless" as const),
      ]),
      stages: maybe(0.3, () => random.some(stages, 1 + random.below(2))),
    };
    const during =
      index > 0 && random.chance(0.25)
        ? {
            _tag: "objective" as const,
            id: `achievement:${random.below(7)}`,
          }
        : undefined;
    const run: Catalog.RunSpec = Record.filter(
      { ...picked, during },
      (value) => value !== undefined
    );
    return goal(String(index), {
      grants: random.chance(0.5) ? random.some(lockedIds, 1) : [],
      run,
      usableInRun: random.chance(0.6),
    });
  });
  // Goals that wait for others, so runs differ in what they open.
  const waiting = Array.from({ length: 3 }, (_, index) =>
    goal(`waiting-${index}`, {
      requires: {
        _tag: random.chance(0.5) ? "all" : "any",
        of: random
          .some(objectives, 2)
          .map(({ id }) => ({ _tag: "objective" as const, id })),
      },
      run: {},
    })
  );
  return makeCatalog(
    [
      ...weapons.map((id) => entity(id, { initial: !locked.has(id) })),
      ...evolved.map((id) => entity(id, { initial: false })),
      ...passives.map((id) => entity(id, { initial: !locked.has(id) })),
      ...arcanas.map((id) => entity(id)),
      ...characters.map((id) =>
        entity(id, {
          initial: !locked.has(id),
          startingWeapons: random.some(weapons, 1),
        })
      ),
      ...stages.map((id) =>
        entity(id, {
          initial: !locked.has(id),
          stageItems: random.some(passives, random.below(3)),
          timeLimit: random.chance(0.5) ? 15 : 30,
        })
      ),
    ],
    [...objectives, ...waiting],
    {
      recipes: evolved.flatMap((result, index) =>
        Array.from({ length: 1 + (index % 2) }, (_, option) => ({
          bases: random.some(weapons, 1 + random.below(2)).map((item) => ({
            item,
          })),
          catalysts: random
            .some(passives, 1)
            .map((item) => ({ item, maxed: false })),
          id: `${result}-${option}`,
          result,
          sources: [],
          type: "evolution" as const,
        }))
      ),
    }
  );
};

interface Need {
  readonly goal: Catalog.Objective;
  readonly items: ReadonlySet<string>;
}

/** Items of a goal, one entry per recipe choice. */
const needsOf = (
  catalog: Catalog.Catalog,
  objective: Catalog.Objective
): readonly Need[] => {
  let sets: readonly (readonly string[])[] = [
    [
      ...(objective.run?.items ?? []).map(({ item }) => item),
      ...(objective.run?.arcanas ?? []),
    ],
  ];
  for (const result of objective.run?.evolve ?? []) {
    sets = sets.flatMap((set) =>
      catalog.recipes
        .filter((recipe) => recipe.result === result)
        .map((recipe) => [
          ...set,
          ...recipe.bases.map(({ item }) => item),
          ...recipe.catalysts.map(({ item }) => item),
        ])
    );
  }
  return sets.map((set) => ({ goal: objective, items: new Set(set) }));
};

const initialOf = (catalog: Catalog.Catalog) =>
  new Set<string>(
    catalog.entities.filter(({ initial }) => initial).map(({ id }) => id)
  );

const meets = (
  requirement: Catalog.Requirement | undefined,
  facts: ReadonlySet<string>
): boolean => {
  if (requirement === undefined) {
    return true;
  }
  if (requirement._tag === "all") {
    return requirement.of.every((child) => meets(child, facts));
  }
  if (requirement._tag === "any") {
    return requirement.of.some((child) => meets(child, facts));
  }
  return requirement._tag !== "count" && facts.has(requirement.id);
};

const inKind = (items: Iterable<string>, kind: string) =>
  [...items].filter((id) => id.startsWith(`${kind}:`));

/** Something turns up in the run when nobody else is in charge of giving it. */
const turnsUp = (
  catalog: Catalog.Catalog,
  { id }: Catalog.Objective,
  item: string
) => {
  const givers = catalog.objectives
    .filter(({ grants }) => grants.some((given) => given === item))
    .map((giver) => giver.id);
  return (
    catalog.entities.some((one) => one.id === item && !one.initial) &&
    (givers.length === 0 || givers.includes(id))
  );
};

const canLast = (
  { minMinute = 0, modes = [], stages }: Catalog.RunSpec,
  stage: Catalog.Entity,
  catalog: Catalog.Catalog
) => {
  const lasts = ({ timeLimit = Infinity }: Catalog.Entity) =>
    modes.includes("endless") || minMinute <= timeLimit;
  const asked = catalog.entities.filter(
    ({ id }) => stages?.includes(id) === true
  );
  return lasts(stage) || (asked.length > 0 && !asked.some(lasts));
};

const isValid = (
  catalog: Catalog.Catalog,
  chosen: readonly Need[],
  character: Catalog.Entity,
  stage: Catalog.Entity,
  facts: ReadonlySet<string>
) => {
  const start = character.startingWeapons ?? [];
  const items = new Set([
    ...start,
    ...chosen.flatMap((need) => [...need.items]),
  ]);
  const runs = chosen.map((need) => need.goal.run ?? {});
  const floor: readonly string[] = stage.stageItems ?? [];
  const weapons = inKind(items, "weapon");
  const isRandom = ({ goal: { run } }: Need) =>
    run?.modes?.includes("random-level-ups") === true;
  const mustPick = (need: Need) =>
    [...need.items].some(
      (id) =>
        !(id.startsWith("arcana:") || start.includes(id) || floor.includes(id))
    );
  const clash = chosen.some(
    (one) =>
      isRandom(one) && chosen.some((other) => other !== one && mustPick(other))
  );
  const simple =
    facts.has(character.id) &&
    facts.has(stage.id) &&
    chosen.every((need) =>
      [...need.items].every(
        (id) =>
          start.includes(id) || facts.has(id) || turnsUp(catalog, need.goal, id)
      )
    ) &&
    weapons.length <= Math.min(6, ...runs.map((run) => run.maxWeapons ?? 6)) &&
    inKind(items, "passive").filter((id) => !floor.includes(id)).length <= 6 &&
    inKind(items, "arcana").length <= 1 &&
    !clash &&
    (chosen.length === 1 ||
      !runs.some(({ exclusive }) => exclusive === true)) &&
    chosen.every(
      ({ goal: { requires, run = {} } }) =>
        meets(requires, facts) &&
        (run.characters?.includes(character.id) ?? true) &&
        (run.stages?.includes(stage.id) ?? true) &&
        canLast(run, stage, catalog)
    );
  if (!simple) {
    return false;
  }
  const during = new Set(facts);
  let waiting = chosen;
  for (;;) {
    const done = waiting.filter((need) => meets(need.goal.run?.during, during));
    if (done.length === 0) {
      return waiting.length === 0;
    }
    waiting = waiting.filter((need) => !done.includes(need));
    for (const { goal: finished } of done) {
      if (finished.usableInRun === true) {
        during.add(finished.id);
        for (const id of finished.grants) {
          during.add(id);
        }
      }
    }
  }
};

type Score = readonly [count: number, opens: number, minute: number];

/** Every valid set of goals, scored the way decision 2 says. */
const everyRun = (catalog: Catalog.Catalog): readonly Score[] => {
  const facts = initialOf(catalog);
  const characters = catalog.entities.filter(
    ({ kind }) => kind === "character"
  );
  const stages = catalog.entities.filter(({ kind }) => kind === "stage");
  const options = catalog.objectives.map((objective) =>
    needsOf(catalog, objective)
  );
  const possible = (chosen: readonly Need[], known: ReadonlySet<string>) =>
    characters.some((character) =>
      stages.some((stage) => isValid(catalog, chosen, character, stage, known))
    );
  let sets: readonly (readonly Need[])[] = [[]];
  for (const needs of options) {
    sets = sets.flatMap((set) => [set, ...needs.map((need) => [...set, need])]);
  }
  /** Goals that could be done on their own, chains aside, with these facts. */
  const doable = (known: ReadonlySet<string>) =>
    options.flatMap((needs) =>
      needs.some(
        (need) => meets(need.goal.run?.during, known) && possible([need], known)
      )
        ? needs.slice(0, 1).map((need) => need.goal.id)
        : []
    );
  const today = new Set(doable(facts));
  return sets
    .filter((set) => set.length > 0 && possible(set, facts))
    .map((set): Score => {
      const ids = new Set(set.map((need) => need.goal.id));
      const after = new Set([
        ...facts,
        ...set.flatMap((need) => [need.goal.id, ...need.goal.grants]),
      ]);
      return [
        set.length,
        doable(after).filter((id) => !(today.has(id) || ids.has(id))).length,
        Math.max(0, ...set.map((need) => need.goal.run?.minMinute ?? 0)),
      ];
    });
};

const compare = (left: Score, right: Score) =>
  right[0] - left[0] || right[1] - left[1] || left[2] - right[2];

const scoreOf = (run: Planner.Run | null): Score | null =>
  run === null ? null : [run.goals.length, run.opens.length, run.exitMinute];

describe("la mejor run frente a la búsqueda exhaustiva", () => {
  it.each(Array.from({ length: 150 }, (_, seed) => seed))(
    "coincide en el caso %i",
    (seed) => {
      const catalog = makeCase(seed);
      const runs = everyRun(catalog);
      const [expected = null] = runs.toSorted(compare);
      const plan = makePlanner(catalog)(makeRequest());

      expect(scoreOf(plan.run)).toStrictEqual(expected);
      expect(plan.proven).toBeTruthy();

      const opening = plan.alternatives.find(
        ({ kind }) => kind === "opens-more"
      );
      const mostOpens = Math.max(0, ...runs.map(([, opens]) => opens));

      expect(opening?.run.opens.length ?? plan.run?.opens.length ?? 0).toBe(
        mostOpens
      );
    }
  );
});
