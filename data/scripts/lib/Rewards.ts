import { Array, Option, pipe } from "effect";

import type { Catalog } from "#contracts";

import { REWARDS } from "../../curated/rewards.ts";
import type { SteamAchievement, WikiFile } from "./Cache.ts";
import type { Lookup } from "./Entities.ts";
import { loose, pageName } from "./Names.ts";
import { linked, plain, tables } from "./Wiki.ts";

/** What each achievement hands out, from the wiki's `Unlocks` column. */
export interface Reward {
  readonly grants: readonly Catalog.EntityId[];
  readonly reveals: readonly Catalog.EntityId[];
}

const NOT_AN_ITEM =
  /skin|starting weapon|gold coins|PowerUp|Reroll|Skip|Banish/u;

export const officialName = (name: string): string =>
  name.replace(/^(?:EXTRA|ADICIONAL): /u, "").trim();

interface Row {
  readonly condition: string;
  readonly name: string;
  readonly unlocks: string;
}

const rowsOf = (wiki: WikiFile): readonly Row[] =>
  pipe(
    tables(wiki.Achievements?.text ?? ""),
    Array.flatten,
    Array.filter((cells) => cells.length >= 4),
    Array.map(([, name = "", condition = "", unlocks = ""]) => ({
      condition: loose(plain(condition)),
      name: loose(plain(name)),
      unlocks,
    }))
  );

export const rewardsIn = (wiki: WikiFile, lookup: Lookup) => {
  const rows = rowsOf(wiki);
  const rowFor = ({ description, name }: SteamAchievement) => {
    const condition = loose(description);
    const isSameName = (row: Row) => row.name === loose(name);
    const isSameCondition = (row: Row) => row.condition === condition;
    return (
      pipe(
        rows,
        Array.findFirst((row) => isSameName(row) && isSameCondition(row)),
        Option.getOrUndefined
      ) ??
      pipe(rows, Array.findFirst(isSameCondition), Option.getOrUndefined) ??
      pipe(rows, Array.findFirst(isSameName), Option.getOrUndefined)
    );
  };

  const stageOrHyper = (page: string, isHyper: boolean) => {
    const stage = lookup(page, ["stage"]);
    if (stage === undefined || !isHyper) {
      return stage;
    }
    const id = stage.slice("stage:".length);
    // Bonus and challenge stages are unlocked with hyper already on.
    return (
      lookup(`Hyper ${page}`, ["feature"]) ?? (id === "" ? undefined : stage)
    );
  };

  return (achievement: SteamAchievement): Reward => {
    const curated = REWARDS[achievement.api_name];
    if (curated !== undefined) {
      return { grants: [], reveals: [], ...curated };
    }
    const unlocks = rowFor(achievement)?.unlocks ?? "";
    const text = plain(unlocks);
    const ownRelic = lookup(officialName(achievement.name), ["relic"]);
    if (NOT_AN_ITEM.test(text)) {
      return {
        grants: Option.toArray(Option.fromUndefinedOr(ownRelic)),
        reveals: [],
      };
    }
    const ids = pipe(
      linked(unlocks),
      Array.map((page) => {
        const name = pageName(page);
        return (
          stageOrHyper(name, text.startsWith("Hyper ")) ??
          lookup(name.replace(/ \([IVXL\d]+\)$/u, ""), [
            "character",
            "weapon",
            "passive",
            "arcana",
            "darkana",
            "pickup",
          ])
        );
      }),
      Array.filter((id) => id !== undefined),
      Array.appendAll(Option.toArray(Option.fromUndefinedOr(ownRelic))),
      Array.dedupe
    );
    return {
      grants: pipe(
        ids,
        Array.filter((id) => !id.startsWith("character:"))
      ),
      reveals: pipe(
        ids,
        Array.filter((id) => id.startsWith("character:"))
      ),
    };
  };
};
