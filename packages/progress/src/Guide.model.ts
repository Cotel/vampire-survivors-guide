import * as Domain from "@alchemy.run/domain";
import { Layer } from "effect";

import { Profile } from "./profile/Profile.aggregate.ts";
import { Progress, ProgressLive } from "./profile/Progress.view.ts";
import {
  SteamAchievements,
  SteamAchievementsLive,
} from "./steam/SteamAchievements.query.ts";

export class Guide extends Domain.Model("Guide", {
  aggregates: [Profile],
  queries: [SteamAchievements],
  views: [Progress],
}) {}

export const GuideHandlers = Layer.mergeAll(
  ProgressLive,
  SteamAchievementsLive
);
