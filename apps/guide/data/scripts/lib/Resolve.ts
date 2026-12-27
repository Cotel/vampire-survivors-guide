import { Array, pipe } from "effect";

import type { Catalog } from "#contracts";

import { ITEM_ROUTES } from "../../curated/items.ts";
import type { Draft } from "./Draft.ts";
import { all, any, done, usable } from "./Draft.ts";

/** Turns a draft into a route with everything it needs before the run. */

export interface World {
  /** Objective that records each Collection entry. */
  readonly collectors: ReadonlyMap<Catalog.EntityId, Catalog.ObjectiveId>;
  readonly entities: ReadonlyMap<Catalog.EntityId, Catalog.Entity>;
  /** Objectives that hand out each entity. */
  readonly granters: ReadonlyMap<Catalog.EntityId, readonly string[]>;
  readonly recipes: ReadonlyMap<Catalog.EntityId, Catalog.Recipe>;
}

export interface Route {
  readonly gaps: readonly string[];
  readonly menu?: Catalog.MenuAction;
  readonly requires: Catalog.Requirement;
  readonly run?: Catalog.RunSpec;
  readonly steps: readonly string[];
}

const RELIC_OF_MODE: Readonly<
  Record<Exclude<Catalog.Mode, "hyper">, Catalog.EntityId>
> = {
  arcanas: "relic:randomazzo",
  darkanas: "relic:darkasso",
  endless: "relic:seventh-trumpet",
  hurry: "relic:sorceress-tears",
  inverse: "relic:gracias-mirror",
  "limit-break": "relic:great-gospel",
  "random-events": "relic:trisection",
  "random-level-ups": "relic:brave-story",
};

/** Boss chests evolve weapons from this minute on in almost every stage. */
const EVOLUTION_MINUTE = 10;
const MORPH_LEVEL = 80;

/**
 * Defeats that a run of 30 minutes can hold. The game itself asks some
 * characters for 100,000 in one run, so this is far below. Totals of one
 * specific enemy are left out: how many of them a run spawns is unknown. So
 * is damage: the tests in the sheet leave some base weapons short.
 */
const RUN_DEFEATS = 8000;
const RUN_MINUTES = 30;

/** Said in the objective itself: no source states that the total fits. */
const DEDUCED =
  "That it fits in a 30-minute run is a deduction. The sources do not say so.";

/** Marks the totals that fit in one run, with the time they take. */
const withinRun = (run: Catalog.RunSpec): Catalog.RunSpec => {
  const { cumulative } = run;
  if (cumulative === undefined) {
    return run;
  }
  const { metric, subject, target } = cumulative;
  if (target === 1) {
    return { ...run, cumulative: { ...cumulative, oneRun: true } };
  }
  return metric === "defeat" && subject === undefined && target <= RUN_DEFEATS
    ? {
        ...run,
        cumulative: { ...cumulative, oneRun: true },
        minMinute: run.minMinute ?? RUN_MINUTES,
      }
    : run;
};

/** The gap to declare when `withinRun` marked a total on its own. */
const deducedGaps = (
  before: Catalog.RunSpec,
  { cumulative }: Catalog.RunSpec
): readonly string[] =>
  cumulative?.oneRun === true &&
  cumulative.target > 1 &&
  before.cumulative?.oneRun !== true
    ? [DEDUCED]
    : [];

interface Need {
  readonly arcanas: readonly Catalog.EntityId[];
  /** One list per weapon that only its owner brings; all must be met. */
  readonly characters: readonly (readonly Catalog.EntityId[])[];
  readonly gaps: readonly string[];
  readonly requires: readonly Catalog.Requirement[];
  readonly stages: readonly (readonly Catalog.EntityId[])[];
  readonly steps: readonly string[];
}

const NOTHING: Need = {
  arcanas: [],
  characters: [],
  gaps: [],
  requires: [],
  stages: [],
  steps: [],
};

const merge = (needs: readonly Need[]): Need => ({
  arcanas: Array.dedupe(
    pipe(
      needs,
      Array.flatMap(({ arcanas }) => arcanas)
    )
  ),
  characters: pipe(
    needs,
    Array.flatMap(({ characters }) => characters)
  ),
  gaps: Array.dedupe(
    pipe(
      needs,
      Array.flatMap(({ gaps }) => gaps)
    )
  ),
  requires: pipe(
    needs,
    Array.flatMap(({ requires }) => requires)
  ),
  stages: pipe(
    needs,
    Array.flatMap(({ stages }) => stages)
  ),
  steps: Array.dedupe(
    pipe(
      needs,
      Array.flatMap(({ steps }) => steps)
    )
  ),
});

/** Options that satisfy every list, or `undefined` when there are none. */
const common = (
  lists: readonly (readonly Catalog.EntityId[])[]
): readonly Catalog.EntityId[] | undefined => {
  const [first, ...rest] = lists;
  const shared = pipe(
    first ?? [],
    Array.filter((id) =>
      pipe(
        rest,
        Array.every((list) => list.includes(id))
      )
    )
  );
  return Array.isReadonlyArrayEmpty(shared) ? undefined : shared;
};

const clash = (
  lists: readonly (readonly Catalog.EntityId[])[],
  message: string
): readonly string[] =>
  Array.isReadonlyArrayNonEmpty(lists) && common(lists) === undefined
    ? [message]
    : [];

const listed = (
  ids: readonly Catalog.EntityId[] | undefined
): readonly (readonly Catalog.EntityId[])[] => (ids === undefined ? [] : [ids]);

/** Cards to equip, and the modes that let the player do it. */
const cards = (
  modes: readonly Catalog.Mode[],
  arcanas: readonly Catalog.EntityId[]
): Pick<Catalog.RunSpec, "arcanas" | "modes"> => {
  const has = (kind: string) =>
    pipe(
      arcanas,
      Array.some((id) => id.startsWith(`${kind}:`))
    );
  const every = Array.dedupe([
    ...modes,
    ...(has("arcana") ? (["arcanas"] as const) : []),
    ...(has("darkana") ? (["darkanas"] as const) : []),
  ]);
  return {
    ...(Array.isReadonlyArrayNonEmpty(arcanas) && { arcanas }),
    ...(Array.isReadonlyArrayNonEmpty(every) && { modes: every }),
  };
};

const flat = (
  requirement: Catalog.Requirement
): readonly Catalog.Requirement[] =>
  requirement._tag === "all"
    ? pipe(requirement.of, Array.flatMap(flat))
    : [requirement];

const withoutRun = (
  { gaps = [], menu, steps = [] }: Draft,
  before: readonly Catalog.Requirement[]
): Route => ({
  gaps,
  ...(menu !== undefined && { menu }),
  requires: all(...pipe(before, Array.flatMap(flat))),
  steps,
});

type ItemAtLevel = NonNullable<Catalog.RunSpec["items"]>[number];

const isSameItem = (one: ItemAtLevel, other: ItemAtLevel) =>
  one.item === other.item && one.level === other.level;

/** What the build has to carry to end up with an item. */
const carrying = (wanted: ItemAtLevel): ItemAtLevel => {
  const { holding, holdingLevel = 1 } = ITEM_ROUTES[wanted.item] ?? {};

  return holding === undefined
    ? wanted
    : { item: holding, level: holdingLevel };
};

/** What to carry for the items of a run, and what of it they do not name. */
const carried = ({ items }: Catalog.RunSpec) => {
  if (items === undefined) {
    return { brought: [], held: {} };
  }
  const needed = Array.dedupeWith(Array.map(items, carrying), isSameItem);

  return {
    brought: Array.differenceWith(isSameItem)(needed, items),
    held: { items: needed },
  };
};

export const resolver = ({
  collectors,
  entities,
  granters,
  recipes,
}: World) => {
  const nameOf = (id: Catalog.EntityId): string => {
    const entity = entities.get(id);
    if (entity === undefined) {
      throw new Error(`Unknown entity ${id}`);
    }
    return entity.name;
  };

  const isInitial = (id: Catalog.EntityId): boolean =>
    entities.get(id)?.initial === true;

  const starters = (weapon: Catalog.EntityId): readonly Catalog.EntityId[] =>
    pipe(
      [...entities.values()],
      Array.filter(({ startingWeapons = [] }) =>
        startingWeapons.includes(weapon)
      ),
      Array.map(({ id }) => id)
    );

  const floors = (item: Catalog.EntityId): readonly Catalog.EntityId[] =>
    pipe(
      [...entities.values()],
      Array.filter(({ stageItems = [] }) => stageItems.includes(item)),
      Array.map(({ id }) => id)
    );

  /** What it takes to hold an item during a run that `self` completes. */
  const holding = (item: Catalog.EntityId, self: string): Need => {
    if (isInitial(item)) {
      return NOTHING;
    }
    const isGranted = pipe(
      granters.get(item) ?? [],
      Array.some((id) => id !== self)
    );
    if (isGranted) {
      return { ...NOTHING, requires: [usable(item)] };
    }
    const route = ITEM_ROUTES[item];
    if (route !== undefined) {
      return merge([
        route.holding === undefined ? NOTHING : holding(route.holding, self),
        {
          arcanas: route.arcanas ?? [],
          characters: listed(route.characters),
          gaps: route.gaps ?? [],
          requires: pipe(route.needs ?? [], Array.map(usable)),
          stages: listed(route.stages),
          steps: route.steps,
        },
      ]);
    }
    if (item.startsWith("passive:")) {
      const stages = floors(item);
      return Array.isReadonlyArrayNonEmpty(stages)
        ? {
            ...NOTHING,
            stages: [stages],
            steps: [`Pick up ${nameOf(item)} from the floor of the map.`],
          }
        : {
            ...NOTHING,
            gaps: [`The sources do not say where to get ${nameOf(item)}.`],
          };
    }
    if (recipes.has(item)) {
      return evolving(item, self);
    }
    const owners = starters(item);
    if (Array.isReadonlyArrayNonEmpty(owners)) {
      return { ...NOTHING, characters: [owners] };
    }
    return {
      ...NOTHING,
      gaps: [`The sources do not say how to get ${nameOf(item)}.`],
    };
  };

  const evolving = (result: Catalog.EntityId, self: string): Need => {
    const recipe = recipes.get(result);
    if (recipe === undefined) {
      return {
        ...NOTHING,
        gaps: [`The sources do not give the recipe for ${nameOf(result)}.`],
      };
    }
    const bases = pipe(
      recipe.bases,
      Array.map(({ item }) => nameOf(item)),
      Array.join(" and ")
    );
    const catalysts = pipe(
      recipe.catalysts,
      Array.map(
        ({ item, maxed }) => `${nameOf(item)}${maxed ? " at max level" : ""}`
      ),
      Array.join(", ")
    );
    const carry = catalysts === "" ? "" : `, carry ${catalysts}`;
    const verb = {
      evolution: `Max out ${bases}${carry} and open a boss chest from minute 10 to get ${nameOf(result)}.`,
      gift: `Max out ${bases}${carry} and open a boss chest: you also receive ${nameOf(result)}.`,
      morph: `Take ${bases}${carry} and reach level 80: it turns into ${nameOf(result)}.`,
      union: `Max out ${bases}${carry} and open a boss chest from minute 10: they unite into ${nameOf(result)}.`,
    }[recipe.type];
    return merge([
      ...pipe(
        recipe.bases,
        Array.map(({ item }) => holding(item, self))
      ),
      ...pipe(
        recipe.catalysts,
        Array.map(({ item }) => holding(item, self))
      ),
      {
        ...NOTHING,
        steps: [verb, ...(recipe.note === undefined ? [] : [recipe.note])],
      },
    ]);
  };

  const oneOf = (
    ids: readonly Catalog.EntityId[]
  ): readonly Catalog.Requirement[] => {
    if (Array.isReadonlyArrayEmpty(ids) || pipe(ids, Array.some(isInitial))) {
      return [];
    }
    const [only, ...others] = pipe(ids, Array.map(usable));
    return only !== undefined && Array.isReadonlyArrayEmpty(others)
      ? [only]
      : [any(...pipe(ids, Array.map(usable)))];
  };

  const modeNeeds = ({
    modes = [],
    stages = [],
  }: Catalog.RunSpec): readonly Catalog.Requirement[] =>
    pipe(
      modes,
      Array.flatMap((mode) => {
        if (mode !== "hyper") {
          return [usable(RELIC_OF_MODE[mode])];
        }
        return pipe(
          stages,
          Array.flatMap((stage) => {
            const id = stage.slice("stage:".length);
            return pipe(
              ["hyper", "dlc-hyper"] as const,
              Array.map(
                (prefix): Catalog.EntityId => `feature:${prefix}-${id}`
              ),
              Array.filter((feature) => entities.has(feature)),
              Array.map(usable)
            );
          })
        );
      })
    );

  const setup = ({
    arcanas = [],
    characters = [],
    modes = [],
    stages = [],
  }: Catalog.RunSpec): readonly string[] => {
    const names = (ids: readonly Catalog.EntityId[]) =>
      ids.length > 4
        ? `${pipe(ids, Array.take(4), Array.map(nameOf), Array.join(", "))} or another option from the list`
        : pipe(ids, Array.map(nameOf), Array.join(" or "));
    const labels = {
      arcanas: "Arcanas",
      darkanas: "Darkanas",
      endless: "Endless",
      hurry: "Hurry",
      hyper: "Hyper",
      inverse: "Inverse",
      "limit-break": "Limit Break",
      "random-events": "Random Events",
      "random-level-ups": "Random LevelUps",
    } satisfies Record<Catalog.Mode, string>;
    return [
      ...(Array.isReadonlyArrayNonEmpty(characters)
        ? [`Choose character: ${names(characters)}.`]
        : []),
      ...(Array.isReadonlyArrayNonEmpty(stages)
        ? [`Choose stage: ${names(stages)}.`]
        : []),
      ...(Array.isReadonlyArrayNonEmpty(modes)
        ? [
            `Turn on: ${pipe(
              modes,
              Array.map((mode) => labels[mode]),
              Array.join(", ")
            )}.`,
          ]
        : []),
      ...(Array.isReadonlyArrayNonEmpty(arcanas)
        ? [
            `Equip at the start: ${pipe(arcanas, Array.map(nameOf), Array.join(", "))}.`,
          ]
        : []),
    ];
  };

  const goals = ({
    items = [],
    minLevel,
    minMinute,
  }: Catalog.RunSpec): readonly string[] => [
    ...pipe(
      items,
      Array.map(({ item, level }) =>
        level > 1
          ? `Level ${nameOf(item)} up to level ${level}.`
          : `Get ${nameOf(item)}.`
      )
    ),
    ...(minLevel === undefined ? [] : [`Reach level ${minLevel}.`]),
    ...(minMinute === undefined || minMinute > 30
      ? []
      : [`Survive until minute ${minMinute}.`]),
  ];

  const recorded = (id: Catalog.EntityId): Catalog.Requirement => {
    const objective = collectors.get(id);
    if (objective === undefined) {
      throw new Error(`No objective records ${id}`);
    }
    return done(objective);
  };

  return (draft: Draft, self: string): Route => {
    const before = [
      ...(draft.needs ?? []),
      ...pipe(draft.collected ?? [], Array.map(recorded)),
    ];
    if (draft.run === undefined) {
      return withoutRun(draft, before);
    }
    const run = withinRun(draft.run);
    const evolved = new Set(run.evolve);
    const need = merge([
      ...pipe(
        run.evolve ?? [],
        Array.map((id) => evolving(id, self))
      ),
      ...pipe(
        run.items ?? [],
        Array.filter(({ item }) => !evolved.has(item)),
        Array.map(({ item }) => holding(item, self))
      ),
    ]);
    const isMorph = pipe(
      [...evolved],
      Array.some((id) => recipes.get(id)?.type === "morph")
    );
    const wanted = [...listed(run.characters), ...need.characters];
    const places = [...listed(run.stages), ...need.stages];
    const characters = common(wanted);
    const stages = common(places);
    const arcanas = Array.dedupe([...(run.arcanas ?? []), ...need.arcanas]);
    const { brought, held } = carried(run);
    const spec: Catalog.RunSpec = {
      ...run,
      ...held,
      ...(characters !== undefined && { characters }),
      ...(stages !== undefined && { stages }),
      ...cards(run.modes ?? [], arcanas),
      ...(isMorph && { minLevel: MORPH_LEVEL }),
      ...(evolved.size > 0 &&
        !isMorph && {
          minMinute: Math.max(EVOLUTION_MINUTE, run.minMinute ?? 0),
        }),
    };
    const requires = pipe(
      [
        ...before,
        ...oneOf(characters ?? []),
        ...oneOf(stages ?? []),
        ...modeNeeds(spec),
        ...pipe(
          arcanas,
          Array.filter((id) => !isInitial(id)),
          Array.map(usable)
        ),
        ...need.requires,
      ],
      Array.flatMap(flat)
    );
    const unique = pipe(
      requires,
      Array.dedupeWith(
        (one, other) => JSON.stringify(one) === JSON.stringify(other)
      )
    );
    return {
      gaps: [
        ...(draft.gaps ?? []),
        ...deducedGaps(draft.run, run),
        ...need.gaps,
        ...clash(wanted, "No single character has all the required weapons."),
        ...clash(places, "No single stage has all the required items."),
      ],
      requires: all(...unique),
      run: spec,
      steps: [
        ...setup(spec),
        ...need.steps,
        ...goals({ items: brought }),
        ...goals(run),
        ...(draft.steps ?? []),
      ],
    };
  };
};
