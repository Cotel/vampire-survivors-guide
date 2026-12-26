import { Match } from "effect";

import { Catalog as Contract } from "#contracts";
import type { Planner } from "#contracts";

import { all, always, any, fact } from "./requirement.ts";
import type { Condition } from "./requirement.ts";

type Catalog = Contract.Catalog;
type Entity = Contract.Entity;
type Mode = Contract.Mode;
type Objective = Contract.Objective;
type Recipe = Contract.Recipe;
type Requirement = Contract.Requirement;
type RunSpec = Contract.RunSpec;

/**
 * What a run can finish for sure, only try because the catalog has a gap, only
 * advance, or only get by rare luck.
 */
export type Tier = "reliable" | "partial" | "progress" | "luck";

/** One concrete way to complete a goal in a run, with base items only. */
export interface Route {
  readonly goal: string;
  readonly tier: Tier;
  /** Before the run. Items, character and stage are checked apart. */
  readonly needs: Condition;
  /** May also be met by earlier goals of the same run. */
  readonly during: Condition;
  /** Everything above plus some character, stage and items that fit. */
  readonly ready: Condition;
  readonly characters: ReadonlySet<string>;
  readonly stages: ReadonlySet<string>;
  readonly modes: readonly Mode[];
  readonly weapons: readonly string[];
  readonly passives: readonly string[];
  readonly arcanas: readonly string[];
  /**
   * The items above that must be unlocked before. The rest turn up in the run:
   * this very goal grants them, or nothing in the catalog does.
   */
  readonly unlocked: ReadonlySet<string>;
  readonly maxWeapons: number;
  readonly exclusive: boolean;
  /** The game picks the items, so no other goal of the run can need one. */
  readonly randomItems: boolean;
  /** Null when the catalog gives no time. */
  readonly minute: number | null;
}

/** A goal done in several runs, one with each character. */
export interface Steps {
  readonly target: number;
  readonly characters: readonly {
    readonly id: string;
    readonly fact: string;
  }[];
}

export interface Goal {
  readonly id: string;
  readonly objective: Objective;
  /** Every fact that becomes true with it, itself included. */
  readonly grants: readonly string[];
  readonly usableInRun: boolean;
  readonly routes: readonly Route[];
  readonly menu: Condition | null;
  readonly steps: Steps | null;
  /** Something it needs from a pack the player does not own. */
  readonly foreign: string | null;
}

export interface Character {
  readonly id: string;
  readonly weapons: readonly string[];
  readonly builds: readonly {
    readonly weapons: readonly string[];
    readonly passives: readonly string[];
    readonly arcanas: readonly string[];
  }[];
}

export interface Stage {
  readonly id: string;
  readonly timeLimit: number;
  readonly floor: ReadonlySet<string>;
}

export interface Model {
  readonly catalog: Catalog;
  readonly goals: ReadonlyMap<string, Goal>;
  readonly excluded: readonly Planner.Excluded[];
  readonly characters: ReadonlyMap<string, Character>;
  readonly stages: ReadonlyMap<string, Stage>;
  readonly initial: ReadonlySet<string>;
  /** Items worth filling a slot with, best first. */
  readonly advice: Readonly<Record<ItemKind, readonly string[]>>;
}

export type ItemKind = "weapons" | "passives" | "arcanas";

export const SLOTS = { arcanas: 1, passives: 6, weapons: 6 } as const;
const ITEM_KINDS: Readonly<Partial<Record<Entity["kind"], ItemKind>>> = {
  arcana: "arcanas",
  darkana: "arcanas",
  passive: "passives",
  weapon: "weapons",
};

type Items = Readonly<Record<ItemKind, readonly string[]>>;
const ITEM_NAMES = ["weapons", "passives", "arcanas"] as const;
const NO_ITEMS: Items = { arcanas: [], passives: [], weapons: [] };

const merge = (left: Items, right: Items): Items => ({
  arcanas: [...new Set([...left.arcanas, ...right.arcanas])],
  passives: [...new Set([...left.passives, ...right.passives])],
  weapons: [...new Set([...left.weapons, ...right.weapons])],
});

/** Every combination of one option per part. */
const combine = (parts: readonly (readonly Items[])[]): readonly Items[] => {
  let combined: readonly Items[] = [NO_ITEMS];
  for (const options of parts) {
    combined = combined.flatMap((left) =>
      options.map((right) => merge(left, right))
    );
  }
  return combined;
};

const makeItems = (
  entities: ReadonlyMap<string, Entity>,
  recipes: ReadonlyMap<string, readonly Recipe[]>
) => {
  const single = (id: string): readonly Items[] => {
    const entity = entities.get(id);
    if (entity === undefined) {
      return [];
    }
    const kind = ITEM_KINDS[entity.kind];
    // Pickups and relics use no slot: the steps already explain them.
    return [kind === undefined ? NO_ITEMS : { ...NO_ITEMS, [kind]: [id] }];
  };
  /** Base items for something evolved, one option per recipe. */
  const evolved = (id: string, seen: ReadonlySet<string>): readonly Items[] => {
    if (seen.has(id)) {
      return [];
    }
    const next = new Set([...seen, id]);
    return (recipes.get(id) ?? []).flatMap((recipe) =>
      combine([
        ...recipe.bases.map(({ item }) =>
          recipes.has(item) ? evolved(item, next) : single(item)
        ),
        ...recipe.catalysts.map(({ item }) =>
          recipes.has(item) ? evolved(item, next) : single(item)
        ),
      ])
    );
  };
  return { evolved, single };
};

type Counted = Readonly<
  Record<"collection" | "hyper-stages", readonly string[]>
>;

const conditionOf = (requirement: Requirement, counted: Counted): Condition =>
  Match.valueTags(requirement, {
    all: ({ of }) => all(of.map((child) => conditionOf(child, counted))),
    any: ({ of }) => any(of.map((child) => conditionOf(child, counted))),
    count: ({ atLeast, of }) => ({
      count: atLeast,
      of: counted[of].map(fact),
    }),
    entity: ({ id }) => fact(id),
    objective: ({ id }) => fact(id),
  });

/** Every entity a requirement names, needed or optional. */
const entitiesOf = (requirement: Requirement): readonly string[] =>
  Match.valueTags(requirement, {
    all: ({ of }) => of.flatMap(entitiesOf),
    any: ({ of }) => of.flatMap(entitiesOf),
    count: () => [],
    entity: ({ id }) => [id],
    objective: () => [],
  });

const tierOf = (objective: Objective, run: RunSpec): Tier => {
  if (objective.luck === "exceptional") {
    return "luck";
  }
  if (objective.verification.status === "partial") {
    return "partial";
  }
  return run.cumulative === undefined || run.cumulative.oneRun === true
    ? "reliable"
    : "progress";
};

const stepsOf = ({ run }: Objective): Steps | null =>
  run?.cumulative?.metric === "complete" &&
  run.characters !== undefined &&
  // A step says nothing about where it was done.
  run.stages === undefined
    ? {
        characters: run.characters.map((id) => ({
          fact: Contract.completedWith(id),
          id,
        })),
        target: run.cumulative.target,
      }
    : null;

/** Prepares the catalog for one set of packs. Pure and slow: do it once. */
export const makeModel = (catalog: Catalog, dlcs: readonly string[]): Model => {
  const packs = new Set<string>(["base", ...dlcs]);
  const entities = new Map(
    catalog.entities
      .filter(({ pack }) => packs.has(pack))
      .map((entity) => [entity.id, entity])
  );
  const objectives = catalog.objectives
    .filter(({ alsoPacks = [], pack }) =>
      [pack, ...alsoPacks].every((id) => packs.has(id))
    )
    .toSorted((left, right) => left.order - right.order);
  const excluded = catalog.objectives.flatMap(
    ({ alsoPacks = [], id, pack }): readonly Planner.Excluded[] => {
      const wanted = [pack, ...alsoPacks];
      const [first, ...rest] = wanted.filter((dlc) => !packs.has(dlc));
      // With none of them it is like any other goal of a DLC nobody asked for.
      return first === undefined || rest.length + 1 === wanted.length
        ? []
        : [{ goal: id, missing: [first, ...rest] }];
    }
  );
  const recipes = new Map<string, readonly Recipe[]>();
  for (const recipe of catalog.recipes) {
    if (entities.has(recipe.result)) {
      recipes.set(recipe.result, [
        ...(recipes.get(recipe.result) ?? []),
        recipe,
      ]);
    }
  }
  const items = makeItems(entities, recipes);
  const ofKind = (kind: Entity["kind"]) =>
    [...entities.values()].filter((entity) => entity.kind === kind);

  const builds = Map.groupBy(catalog.builds, ({ character }) => character);
  /** Advice names evolved weapons too: what goes in the slot is the base. */
  const baseItems = (ids: readonly string[], kind: ItemKind) => [
    ...new Set(
      ids.flatMap((id) => {
        const [first] = recipes.has(id)
          ? items.evolved(id, new Set())
          : items.single(id);
        return first?.[kind] ?? [];
      })
    ),
  ];
  const characters = new Map(
    ofKind("character").map(({ id, startingWeapons = [] }) => [
      id,
      {
        builds: (builds.get(id) ?? []).map((build) => ({
          arcanas: baseItems(build.arcanas, "arcanas"),
          passives: baseItems(build.passives, "passives"),
          weapons: baseItems(build.weapons, "weapons"),
        })),
        id,
        weapons: startingWeapons,
      },
    ])
  );
  const stages = new Map(
    ofKind("stage").map(({ id, stageItems = [], timeLimit }) => [
      id,
      {
        floor: new Set<string>(stageItems),
        id,
        timeLimit: timeLimit ?? Number.POSITIVE_INFINITY,
      },
    ])
  );

  const initial = new Set(
    [...entities.values()]
      .filter((entity) => entity.initial)
      .map(({ id }) => id)
  );
  const granted = new Set<string>(
    catalog.objectives.flatMap(({ grants }) => grants)
  );

  const counted = {
    collection: objectives
      .filter(({ facets }) => facets.includes("collection"))
      .map(({ id }) => id),
    "hyper-stages": [...entities.keys()].filter((id) =>
      id.startsWith("feature:hyper-")
    ),
  };

  const routesOf = (objective: Objective, run: RunSpec): readonly Route[] => {
    const needs = conditionOf(objective.requires, counted);
    const during =
      run.during === undefined ? always : conditionOf(run.during, counted);
    const modes = run.modes ?? [];
    const minute = run.minMinute ?? null;
    const maxWeapons = Math.min(run.maxWeapons ?? SLOTS.weapons, SLOTS.weapons);
    const options = combine([
      ...(run.items ?? []).map(({ item }) => items.single(item)),
      ...(run.arcanas ?? []).map((arcana) => items.single(arcana)),
      ...(run.evolve ?? []).map((result) => items.evolved(result, new Set())),
    ]);
    return options.flatMap((option): readonly Route[] => {
      const fitting = [...characters.values()].filter(
        ({ id, weapons }) =>
          (run.characters === undefined || run.characters.includes(id)) &&
          (weapons.length + option.weapons.length <= maxWeapons ||
            new Set([...weapons, ...option.weapons]).size <= maxWeapons)
      );
      const listed = [...stages.values()].filter(
        ({ id }) => run.stages === undefined || run.stages.includes(id)
      );
      const inTime = listed.filter(
        ({ timeLimit }) =>
          modes.includes("endless") || (minute ?? 0) <= timeLimit
      );
      // The Reaper does not end the run: some goals are about outliving it.
      const outlives = run.stages !== undefined && inTime.length === 0;
      const places = (outlives ? listed : inTime).filter(
        ({ floor }) =>
          option.passives.filter((passive) => !floor.has(passive)).length <=
          SLOTS.passives
      );
      if (
        fitting.length === 0 ||
        places.length === 0 ||
        option.arcanas.length > SLOTS.arcanas
      ) {
        return [];
      }
      const unlocked = new Set(
        ITEM_NAMES.flatMap((kind) => option[kind]).filter(
          (id) =>
            initial.has(id) ||
            (granted.has(id) && !objective.grants.some((own) => own === id))
        )
      );
      const mustUnlock = (ids: readonly string[]) =>
        ids.filter((id) => unlocked.has(id)).map(fact);
      const starters = fitting.filter(({ weapons }) =>
        weapons.some((weapon) => option.weapons.includes(weapon))
      );
      const others = fitting.filter(
        (character) => !starters.includes(character)
      );
      return [
        {
          arcanas: option.arcanas,
          characters: new Set(fitting.map(({ id }) => id)),
          during,
          exclusive: run.exclusive === true,
          goal: objective.id,
          maxWeapons,
          minute,
          modes,
          needs,
          passives: option.passives,
          randomItems: modes.includes("random-level-ups"),
          ready: all([
            needs,
            during,
            any(places.map(({ id }) => fact(id))),
            // The weapon a character starts with needs no unlocking.
            any([
              all([
                any(others.map(({ id }) => fact(id))),
                ...mustUnlock(option.weapons),
              ]),
              ...starters.map(({ id, weapons }) =>
                all([
                  fact(id),
                  ...mustUnlock(
                    option.weapons.filter((weapon) => !weapons.includes(weapon))
                  ),
                ])
              ),
            ]),
            ...mustUnlock(option.passives),
            ...mustUnlock(option.arcanas),
          ]),
          stages: new Set(places.map(({ id }) => id)),
          tier: tierOf(objective, run),
          unlocked,
          weapons: option.weapons,
        },
      ];
    });
  };

  const foreign = new Set<string>(
    catalog.entities.filter(({ pack }) => !packs.has(pack)).map(({ id }) => id)
  );

  const goals = new Map(
    objectives.map((objective) => {
      const usable = objective.verification.status !== "unverified";
      return [
        objective.id,
        {
          foreign:
            entitiesOf(objective.requires).find((id) => foreign.has(id)) ??
            null,
          grants: [objective.id, ...objective.grants],
          id: objective.id,
          menu:
            usable && objective.menu !== undefined
              ? conditionOf(objective.requires, counted)
              : null,
          objective,
          routes:
            usable && objective.run !== undefined
              ? routesOf(objective, objective.run)
              : [],
          steps: stepsOf(objective),
          usableInRun: objective.usableInRun === true,
        },
      ];
    })
  );

  const scores = new Map(
    catalog.ratings.map(({ item, score }) => [item, score])
  );
  const ranked = (...kinds: readonly Entity["kind"][]) =>
    kinds
      .flatMap(ofKind)
      .map(({ id }) => id)
      .filter((id) => scores.has(id) && !recipes.has(id))
      .toSorted(
        (left, right) => (scores.get(right) ?? 0) - (scores.get(left) ?? 0)
      );

  return {
    advice: {
      arcanas: ranked("arcana", "darkana"),
      passives: ranked("passive"),
      weapons: ranked("weapon"),
    },
    catalog,
    characters,
    excluded,
    goals,
    initial,
    stages,
  };
};
