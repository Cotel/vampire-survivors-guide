import { Array, Option, pipe, Record } from "effect";

import type { Catalog } from "#contracts";

import { STAT_ITEMS } from "../../curated/tokens.ts";
import type { BionessFile, TokensFile } from "./Cache.ts";
import type { Lookup } from "./Entities.ts";
import { pageName } from "./Names.ts";

/** Reads the builds and tiers of the Bioness sheet. */

export const BIONESS_SOURCE = "bioness";

const ITEM_KINDS = ["weapon", "passive", "arcana", "darkana"] as const;

/** Best to worst. The sheet leaves other marks, such as `WS`, unranked. */
const TIERS = ["S", "A", "B", "C", "D", "F"];

type Row = Readonly<Record<string, { link?: string; text: string }>>;

/** Rows after the header, by column letter. */
const rowsOf = (file: BionessFile, sheet: string): readonly Row[] => {
  const rows = new Map<
    number,
    Record<string, { link?: string; text: string }>
  >();
  for (const [reference, cell] of Record.toEntries(file[sheet] ?? {})) {
    const { column = "", row = "" } =
      /^(?<column>[A-Z]+)(?<row>\d+)$/u.exec(reference)?.groups ?? {};
    rows.set(Number(row), { ...rows.get(Number(row)), [column]: cell });
  }
  return pipe(
    [...rows.entries()],
    Array.filter(([row]) => row > 1),
    Array.map(([, cells]) => cells)
  );
};

/** `Slash (XVI)` and `XVI - Slash` are both `Slash`. */
const plain = (name: string): string =>
  pageName(name)
    .replace(/ \([XVI\d]+\)$/u, "")
    .replace(/^[XVI]+ - /u, "")
    .replace(/^(?<mini>Mini \w+) \(.+\)$/u, "$<mini>");

const itemOf = (
  token: string,
  names: TokensFile,
  lookup: Lookup
): Catalog.EntityId | undefined => {
  const kinds = pipe(
    ["arcana", "darkana"] as const,
    Array.filter((kind) => token.startsWith(kind))
  );
  return (
    STAT_ITEMS[token] ??
    lookup(
      plain(names[token] ?? token),
      Array.isReadonlyArrayNonEmpty(kinds) ? kinds : ITEM_KINDS
    )
  );
};

export const buildsOf = (
  file: BionessFile,
  names: TokensFile,
  lookup: Lookup
): readonly Catalog.Build[] =>
  pipe(
    rowsOf(file, "Characters"),
    Array.flatMap(({ C: who, E: first, F: second }) => {
      const character = lookup(who?.text ?? "", ["character"]);
      return pipe(
        [first, second],
        Array.flatMap((cell): readonly Catalog.Build[] => {
          if (cell?.link === undefined || character === undefined) {
            return [];
          }
          // The first token is the character, which the row already names.
          const [, ...tokens] = (cell.link.split("#")[1] ?? "").split(",");
          const items = pipe(
            tokens,
            Array.map((token) => ({
              id: itemOf(token, names, lookup),
              name: names[token] ?? token,
            }))
          );
          const ofKind = (...kinds: readonly string[]) =>
            pipe(
              items,
              Array.flatMap(({ id }) =>
                id !== undefined && kinds.includes(id.split(":")[0] ?? "")
                  ? [id]
                  : []
              ),
              Array.dedupe
            );
          return [
            {
              arcanas: ofKind("arcana", "darkana"),
              character,
              label: cell.text,
              passives: ofKind("passive"),
              sources: [BIONESS_SOURCE],
              unresolved: pipe(
                items,
                Array.filter(({ id }) => id === undefined),
                Array.map(({ name }) => name)
              ),
              weapons: ofKind("weapon"),
            },
          ];
        })
      );
    })
  );

interface Ranked {
  readonly name: string;
  readonly tier: string;
}

const SHEETS = [
  { kinds: ["character"], name: "C", sheet: "Characters", tier: "G" },
  { kinds: ["weapon"], name: "C", sheet: "Weapons", tier: "F" },
  { kinds: ["passive"], name: "B", sheet: "Passive Items", tier: "D" },
  {
    kinds: ["arcana", "darkana"],
    name: "B",
    sheet: "ArcanaDarkana",
    tier: "D",
  },
] as const;

/**
 * The tier sets the step and the place inside it breaks ties: rows go from
 * best to worst.
 */
const scoreOf = (place: number, size: number, tier: string): number => {
  const step = TIERS.length - 1 - TIERS.indexOf(tier);
  const within = 1 - place / size;
  return Math.round(((step + within) / TIERS.length) * 1000) / 1000;
};

/** Ratings, and the names in the sheet that match no entity. */
export const ratingsOf = (
  file: BionessFile,
  lookup: Lookup
): {
  readonly ratings: readonly Catalog.Rating[];
  readonly unknown: readonly string[];
} => {
  const found = pipe(
    SHEETS,
    Array.flatMap(({ kinds, name, sheet, tier }) => {
      const ranked = pipe(
        rowsOf(file, sheet),
        Array.map((row): Ranked => ({
          name: row[name]?.text ?? "",
          tier: (row[tier]?.text ?? "").trim(),
        })),
        Array.filter((row) => TIERS.includes(row.tier))
      );
      return pipe(
        ranked,
        Array.map((row) => {
          const peers = pipe(
            ranked,
            Array.filter((other) => other.tier === row.tier)
          );
          return {
            item: Option.fromUndefinedOr(lookup(plain(row.name), kinds)),
            name: row.name,
            original: row.tier,
            score: scoreOf(peers.indexOf(row), peers.length, row.tier),
          };
        })
      );
    })
  );
  return {
    ratings: pipe(
      found,
      Array.flatMap(({ item, original, score }) =>
        Option.isSome(item)
          ? [{ item: item.value, original, score, sources: [BIONESS_SOURCE] }]
          : []
      ),
      Array.dedupeWith((one, other) => one.item === other.item)
    ),
    unknown: pipe(
      found,
      Array.filter(({ item }) => Option.isNone(item)),
      Array.map(({ name }) => name)
    ),
  };
};
