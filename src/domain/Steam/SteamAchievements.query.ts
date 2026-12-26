import * as Domain from "@alchemy.run/domain";
import { Effect } from "effect";

import { Ids, Progress } from "#contracts";

import { mustOwn, NotOwner } from "../Profile/NotOwner.rejection.ts";
import { Session } from "../Session.middleware.ts";
import {
  AchievementSource,
  SteamProfilePrivate,
  SteamUnavailable,
} from "./AchievementSource.ts";

export class SteamAchievements extends Domain.Query(
  "SteamAchievements",
  {
    input: { profileId: Ids.ProfileId },
    middleware: [Session],
    rejects: [NotOwner, SteamProfilePrivate, SteamUnavailable],
    success: Progress.SteamAchievementList,
  },
  { description: "What Steam says now. It saves nothing." }
) {}

export const SteamAchievementsLive = SteamAchievements.toLayer(
  Effect.gen(function* () {
    const source = yield* AchievementSource;

    return Effect.fn("SteamAchievements.answer")(function* ({ profileId }) {
      yield* mustOwn(profileId);

      return yield* source.read(profileId);
    });
  })
);
