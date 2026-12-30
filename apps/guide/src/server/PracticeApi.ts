import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect, Layer } from "effect";

import { AchievementSource, Ids } from "#domain";

import { boundResources, makeHostedApp } from "./Hosted.ts";
import type { Resources } from "./Hosted.ts";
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

/** The Api that signs anyone in at once as the same player. Never deploy it. */
export const PracticeApi = (resources: Resources) =>
  Cloudflare.Worker(
    "Practice",
    { main: import.meta.url },
    makeHostedApp(resources, Layer.mergeAll(SignIn, Achievements))
  );

export default Effect.flatMap(boundResources, PracticeApi);
