import { Array, Option } from "effect";

import type { Catalog, Planner } from "#contracts";

import * as Lookup from "./Lookup.ts";

const list = new Intl.ListFormat("es", { type: "conjunction" });

/** Why a goal is out of the total: it takes DLCs the player does not own. */
export const textOf = (
  catalog: Pick<Catalog.Catalog, "objectives" | "packs">,
  { goal, missing }: Planner.Excluded
): string => {
  const name = Option.match(Lookup.findObjective(catalog, goal), {
    onNone: () => "Un objetivo",
    onSome: (objective) =>
      objective.spoiler ? "Un secreto" : Lookup.nameOf(objective),
  });
  const names = Array.map(missing, (id) =>
    Option.match(
      Array.findFirst(catalog.packs, (pack) => pack.id === id),
      {
        onNone: () => "otro DLC",
        onSome: (pack) => pack.name,
      }
    )
  );

  return `${name} no cuenta en tu total: también necesita ${list.format(names)}.`;
};
