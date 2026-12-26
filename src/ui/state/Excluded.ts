import { Array, Option } from "effect";

import type { Catalog } from "#contracts";

export interface Excluded {
  readonly goal: string;
  readonly missing: readonly string[];
}

const list = new Intl.ListFormat("es", { type: "conjunction" });

const findNamed = <Named extends { readonly id: string }>(
  all: readonly Named[],
  id: string
) => Array.findFirst(all, (named) => named.id === id);

/** Why a goal is out of the total: it takes DLCs the player does not own. */
export const textOf = (
  { objectives, packs }: Pick<Catalog.Catalog, "objectives" | "packs">,
  { goal, missing }: Excluded
): string => {
  const name = Option.match(findNamed(objectives, goal), {
    onNone: () => "Un objetivo",
    onSome: ({ name: original, nameEs, spoiler }) =>
      spoiler ? "Un secreto" : (nameEs ?? original),
  });
  const names = Array.map(missing, (id) =>
    Option.match(findNamed(packs, id), {
      onNone: () => "otro DLC",
      onSome: (pack) => pack.name,
    })
  );

  return `${name} no cuenta en tu total: también necesita ${list.format(names)}.`;
};
