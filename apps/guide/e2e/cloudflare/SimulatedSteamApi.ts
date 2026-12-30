import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect, Layer, Option } from "effect";
import { HttpClient, HttpClientResponse, UrlParams } from "effect/http";
import type { HttpClientRequest } from "effect/http";

import { SteamLive } from "../../src/server/App.ts";
import { boundResources, makeHostedApp } from "../../src/server/Hosted.ts";
import type { Resources } from "../../src/server/Hosted.ts";
import { confirmAnswer } from "../../test/server/steam.ts";

const answerOf = (profileId: string) => {
  if (profileId.endsWith("8")) {
    return { error: "Profile is not public", success: false };
  }

  if (profileId.endsWith("9")) {
    return { error: "Steam is down", success: false };
  }

  return { achievements: [], success: true };
};

const achievementsOf = ({ urlParams }: HttpClientRequest.HttpClientRequest) => {
  const profileId = Option.getOrElse(
    UrlParams.getFirst(urlParams, "steamid"),
    () => ""
  );

  return Response.json({ playerstats: answerOf(profileId) });
};

/**
 * Confirms the answers the tests sign, and nobody has achievements yet. Those of
 * a player ending in 8 are private; in 9, Steam fails.
 */
const SimulatedSteam = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request) =>
    Effect.succeed(
      HttpClientResponse.fromWeb(
        request,
        request.url.endsWith("/openid/login")
          ? confirmAnswer(request)
          : achievementsOf(request)
      )
    )
  )
);

const Steam = SteamLive.pipe(Layer.provide(SimulatedSteam));

/**
 * The deployed Api in everything but who answers for Steam: anyone gets in as
 * anyone. Only the stack of these tests names it.
 */
export const SimulatedSteamApi = (resources: Resources) =>
  Cloudflare.Worker(
    "SimulatedSteam",
    { main: import.meta.url },
    makeHostedApp(resources, Steam)
  );

export default Effect.flatMap(boundResources, SimulatedSteamApi);
