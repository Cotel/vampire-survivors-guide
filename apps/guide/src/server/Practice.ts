import { Config, Effect, Layer } from "effect";

import { Ids } from "#contracts";
import {
  AchievementSource,
  SteamProfilePrivate,
  SteamUnavailable,
} from "#domain";

import { SteamOpenId } from "./SteamOpenId.ts";

const player = Ids.ProfileId.make("76561190000000001");

export const LocalSteamOpenId = Layer.succeed(SteamOpenId, {
  loginUrl: (state) => `/api/auth/steam/callback?state=${state}`,
  // Random each time, so it stands in for Steam's own answer id.
  verify: ({ state }) => Effect.succeed({ answerId: state, profileId: player }),
});

/** `LOCAL_ACHIEVEMENTS`: the API names Steam would give, split by commas. */
export const LocalAchievements = Layer.effect(
  AchievementSource,
  Effect.gen(function* () {
    const names = yield* Config.String("LOCAL_ACHIEVEMENTS").pipe(
      Config.withDefault("")
    );
    const achieved = names === "" ? [] : names.split(",");

    return AchievementSource.of({
      read: Effect.fn("LocalAchievements.read")(function* (profileId) {
        if (profileId.endsWith("8")) {
          return yield* new SteamProfilePrivate();
        }

        if (profileId.endsWith("9")) {
          return yield* new SteamUnavailable();
        }

        return { achieved, tracked: achieved };
      }),
    });
  })
);
