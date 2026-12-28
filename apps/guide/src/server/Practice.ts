import { Effect, Layer } from "effect";

import { Ids } from "#contracts";
import { AchievementSource } from "#domain";

import { SteamOpenId } from "./SteamOpenId.ts";

const player = Ids.ProfileId.make("76561190000000001");

const SignIn = Layer.succeed(SteamOpenId, {
  loginUrl: (state) => `/api/auth/steam/callback?state=${state}`,
  // Random each time, so it stands in for Steam's own answer id.
  verify: ({ state }) => Effect.succeed({ answerId: state, profileId: player }),
});

const Achievements = Layer.succeed(AchievementSource, {
  read: () => Effect.succeed({ achieved: [], tracked: [] }),
});

/** Signs anyone in at once as the same player, who has no achievements. */
export const PracticeSteam = Layer.mergeAll(SignIn, Achievements);
