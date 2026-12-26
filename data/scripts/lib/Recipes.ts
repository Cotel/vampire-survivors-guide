import { Array, Option, pipe, Record } from "effect";

import type { Catalog } from "#contracts";

import { RECIPES } from "../../curated/recipes.ts";
import type { Lookup, Page } from "./Entities.ts";
import { pageName } from "./Names.ts";
import { plain } from "./Wiki.ts";

/** Passives of version 1.0 recipes only need to be held, except in these. */
const MAXED_IN_1_0: ReadonlySet<Catalog.EntityId> = new Set([
  "weapon:infinite-corridor",
  "weapon:crimson-shroud",
  "weapon:sole-solution",
  "weapon:ashes-of-muspell",
]);

const TYPES: Readonly<Record<string, Catalog.Recipe["type"]>> = {
  Evolution: "evolution",
  Gift: "gift",
  Union: "union",
};

const TECH = " tech";

const partsOf = ({ box }: Page): readonly string[] =>
  pipe(
    Record.toEntries(box.fields),
    Array.filter(([key]) => /^requires\d$/u.test(key)),
    Array.map(([, value]) => pageName(plain(value))),
    Array.filter((name) => name !== "")
  );

/** `evolution = X` in the page of the base weapon, read backwards. */
const basesByResult = (
  pages: readonly Page[],
  lookup: Lookup
): ReadonlyMap<Catalog.EntityId, Catalog.EntityId> =>
  new Map(
    pipe(
      pages,
      Array.flatMap(({ box, entity }) => {
        const name = pageName(plain(box.fields.evolution ?? ""));
        const result = name === "" ? undefined : lookup(name, ["weapon"]);
        return result === undefined ? [] : [[result, entity.id] as const];
      })
    )
  );

export const recipesOf = (
  pages: readonly Page[],
  version10: ReadonlySet<Catalog.EntityId>,
  lookup: Lookup
): readonly Catalog.Recipe[] => {
  const curated = new Set(
    pipe(
      RECIPES,
      Array.map(({ result }) => result)
    )
  );
  const bases = basesByResult(pages, lookup);
  const read = pipe(
    pages,
    Array.filter(
      ({ entity }) => entity.kind === "weapon" && !curated.has(entity.id)
    ),
    Array.flatMap((page): readonly Catalog.Recipe[] => {
      const parts = partsOf(page);
      if (Array.isReadonlyArrayEmpty(parts)) {
        return [];
      }
      const { entity } = page;
      const techs = pipe(
        parts,
        Array.filter((name) => name.endsWith(TECH))
      );
      const items = pipe(
        parts,
        Array.filter((name) => !name.endsWith(TECH))
      );
      const ids = pipe(
        items,
        Array.map((name) => {
          const id = lookup(name, ["weapon", "passive", "relic"]);
          if (id === undefined) {
            throw new Error(`Recipe of ${entity.name}: unknown item ${name}`);
          }
          return id;
        })
      );
      const weapons = pipe(
        ids,
        Array.filter((id) => id.startsWith("weapon:"))
      );
      const needsMax = !version10.has(entity.id) || MAXED_IN_1_0.has(entity.id);
      const base = pipe(
        weapons,
        Array.match({
          onEmpty: () =>
            Option.toArray(Option.fromNullishOr(bases.get(entity.id))),
          onNonEmpty: (found): readonly Catalog.EntityId[] => found,
        })
      );
      return [
        {
          bases: pipe(
            base,
            Array.map((item) => ({ item }))
          ),
          catalysts: pipe(
            ids,
            Array.filter((id) => !id.startsWith("weapon:")),
            Array.map((item) => ({
              item,
              maxed: needsMax && item.startsWith("passive:"),
            }))
          ),
          id: `recipe:${entity.id.slice("weapon:".length)}`,
          result: entity.id,
          sources: [`wiki:${page.title}`, "wiki:Evolution"],
          type: TYPES[page.box.fields.type ?? ""] ?? "evolution",
          ...(Array.isReadonlyArrayNonEmpty(techs) && {
            note: `Requires glimmering the ${pipe(
              techs,
              Array.map((tech) => `"${tech.slice(0, -TECH.length)}"`),
              Array.join(" and ")
            )} ${techs.length > 1 ? "techs" : "tech"} during the run.`,
          }),
        },
      ];
    })
  );
  return [...read, ...RECIPES];
};
