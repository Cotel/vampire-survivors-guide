import * as Domain from "@alchemy.run/domain";
import { Layer } from "effect";

import { Profile } from "./Profile/Profile.aggregate.ts";
import { Progress, ProgressLive } from "./Profile/Progress.view.ts";
import {
  SteamAchievements,
  SteamAchievementsLive,
} from "./Steam/SteamAchievements.query.ts";

export class Guide extends Domain.Model("Guide", {
  aggregates: [Profile],
  queries: [SteamAchievements],
  views: [Progress],
}) {}

export const GuideHandlers = Layer.mergeAll(
  ProgressLive,
  SteamAchievementsLive
);
