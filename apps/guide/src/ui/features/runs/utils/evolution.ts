import { Array, Order, pipe } from "effect";

import type { Catalog } from "#catalog";
import type { Planner } from "#planner/schema";
import * as Guide from "#ui/stores/guide.ts";

export interface Evolution {
  readonly recipe: Catalog.Recipe;
  /** What the build does not carry. Empty when it can be made. */
  readonly missing: readonly string[];
  /** Some goal of the run asks for the result. */
  readonly isGoal: boolean;
}

const ingredientsOf = ({
  bases,
  catalysts,
}: Catalog.Recipe): readonly string[] =>
  Array.map([...bases, ...catalysts], ({ item }) => item);

const missingFrom = (
  recipe: Catalog.Recipe,
  carried: ReadonlySet<string>
): readonly string[] =>
  Array.filter(ingredientsOf(recipe), (item) => !carried.has(item));

/** An evolved weapon can be the base of another one, so it goes on until nothing is added. */
const carriedWithResults = (
  recipes: readonly Catalog.Recipe[],
  carried: ReadonlySet<string>
): ReadonlySet<string> => {
  const results = Array.map(
    Array.filter(
      recipes,
      (recipe) =>
        !carried.has(recipe.result) &&
        Array.isReadonlyArrayEmpty(missingFrom(recipe, carried))
    ),
    ({ result }) => result
  );

  return Array.isReadonlyArrayEmpty(results)
    ? carried
    : carriedWithResults(recipes, new Set([...carried, ...results]));
};

const wantedIn = (
  { objectives }: Pick<Catalog.Catalog, "objectives">,
  run: Planner.Run
): ReadonlySet<string> => {
  const goals = new Set(Array.map(run.goals, ({ id }) => id));

  return new Set(
    pipe(
      objectives,
      Array.filter(({ id }) => goals.has(id)),
      Array.flatMap(({ collects, run: spec }) => [
        ...(spec?.evolve ?? []),
        ...(collects === undefined ? [] : [collects]),
      ])
    )
  );
};

const isReady = ({ missing }: Evolution): boolean =>
  Array.isReadonlyArrayEmpty(missing);

const rankOf = (evolution: Evolution): number => {
  if (!isReady(evolution)) {
    return 2;
  }

  return evolution.isGoal ? 0 : 1;
};

/** The evolutions the weapons of a run lead to: the ones for a goal first, then the ready ones. */
export const inRun = (
  catalog: Pick<Catalog.Catalog, "entities" | "objectives" | "recipes">,
  { dlcs, run }: { readonly dlcs: readonly string[]; readonly run: Planner.Run }
): readonly Evolution[] => {
  const packs = new Set(["base", ...dlcs]);
  const owned = new Set(
    Array.map(
      Array.filter(catalog.entities, ({ pack }) => packs.has(pack)),
      ({ id }) => id
    )
  );
  const recipes = Array.filter(catalog.recipes, ({ result }) =>
    owned.has(result)
  );
  const carried = carriedWithResults(
    recipes,
    new Set(Array.map(Guide.pieces(run), ({ id }) => id))
  );
  const wanted = wantedIn(catalog, run);

  return pipe(
    recipes,
    Array.filter(({ bases }) =>
      Array.some(bases, ({ item }) => carried.has(item))
    ),
    Array.map((recipe) => ({
      isGoal: wanted.has(recipe.result),
      missing: missingFrom(recipe, carried),
      recipe,
    })),
    Array.sortWith(rankOf, Order.Number)
  );
};
