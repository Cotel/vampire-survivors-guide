import { Array, Option } from "effect";

import type { Catalog } from "#catalog";
import type { Planner } from "#planner/schema";
import * as Lookup from "#ui/utils/lookup.ts";

const list = new Intl.ListFormat("en", { type: "conjunction" });

/** Why a goal is out of the total: it takes DLCs the player does not own. */
export const textOf = (
  catalog: Pick<Catalog.Catalog, "objectives" | "packs">,
  { goal, missing }: Planner.Excluded
): string => {
  const name = Option.match(Lookup.findObjective(catalog, goal), {
    onNone: () => "A goal",
    onSome: (objective) =>
      objective.spoiler ? "A secret" : Lookup.nameOf(objective),
  });
  const names = Array.map(missing, (id) =>
    Option.match(
      Array.findFirst(catalog.packs, (pack) => pack.id === id),
      {
        onNone: () => "another DLC",
        onSome: (pack) => pack.name,
      }
    )
  );

  return `${name} doesn't count towards your total: it also needs ${list.format(names)}.`;
};
