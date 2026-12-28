import * as Domain from "@alchemy.run/domain";
import { Context } from "effect";
import type { Effect } from "effect";

import type * as Ids from "../Ids.ts";
import type * as Progress from "../Progress.ts";

/** The player hides their game details on Steam. */
export class SteamProfilePrivate extends Domain.Rejection(
  "SteamProfilePrivate"
) {}

/** Steam did not give a usable answer. Saved progress is not affected. */
export class SteamUnavailable extends Domain.Rejection("SteamUnavailable") {}

/** Where the achievements of a player come from. The server provides it. */
export class AchievementSource extends Context.Service<
  AchievementSource,
  {
    readonly read: (
      profileId: Ids.ProfileId
    ) => Effect.Effect<
      Progress.SteamAchievementList,
      SteamProfilePrivate | SteamUnavailable
    >;
  }
>()("VampireSurvivorsGuide/AchievementSource") {}
