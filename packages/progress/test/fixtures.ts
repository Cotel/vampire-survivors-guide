import { Effect, Layer } from "effect";

import type { Catalog } from "#catalog";

import * as Ids from "../src/Ids.ts";
import type * as Progress from "../src/Progress.ts";
import { AchievementSource } from "../src/steam/AchievementSource.ts";

/** Invented accounts: neither belongs to a real player. */
export const player = Ids.ProfileId.make("76561190000000001");
export const stranger = Ids.ProfileId.make("76561190000000002");

export const runId = Ids.RunId.make("run-1");
export const otherRunId = Ids.RunId.make("run-2");

export const garlic = "achievement:garlic";
export const hollowHeart = "achievement:hollow-heart";
export const arca = "purchase:arca";
export const secret = "secret:exdash";

export const setup: Progress.Setup = {
  dlcs: ["moonspell"],
  gameVersion: "1.13",
  platform: "steam",
};

export const bindings: readonly Catalog.Binding[] = [
  { entryId: garlic, steam: "GARLIC" },
  { entryId: hollowHeart, steam: "HOLLOW_HEART" },
  { entryId: arca, save: { id: "ARCA", list: "BoughtCharacters" } },
  { entryId: secret, save: { id: "EXDASH", list: "Secrets" } },
];

export const steamAnswers = (achievements: Progress.SteamAchievementList) =>
  Layer.succeed(AchievementSource, {
    read: () => Effect.succeed(achievements),
  });

export const entity = (id: string, gameId?: string): Catalog.Entity => ({
  ...(gameId !== undefined && { gameId }),
  id,
  initial: false,
  kind: "pickup",
  name: id,
  pack: "base",
  sources: [],
});

export const objective = (
  id: string,
  cumulative: Catalog.Cumulative,
  run: Catalog.RunSpec = {}
): Catalog.Objective => ({
  facets: ["achievement"],
  grants: [],
  id,
  luck: "none",
  name: id,
  order: 0,
  pack: "base",
  requires: { _tag: "all", of: [] },
  reveals: [],
  run: { ...run, cumulative },
  sources: ["test"],
  spoiler: false,
  steps: [],
  trigger: "",
  verification: { gaps: [], status: "verified" },
});
