import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect, Layer, Option } from "effect";
import { HttpClient, HttpClientResponse, UrlParams } from "effect/http";
import type { HttpClientRequest } from "effect/http";

import { makeApp, SteamLive } from "../../src/server/App.ts";
import { HostedLive } from "../../src/server/Hosted.ts";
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
 * The deployed Worker in everything but who answers for Steam: anyone gets in
 * as anyone. Only the stack of these tests names it.
 */
export default class SimulatedSteamWorker extends Cloudflare.Worker<SimulatedSteamWorker>()(
  "SimulatedSteam",
  { main: import.meta.url },
  makeApp.pipe(Effect.provide(HostedLive.pipe(Layer.provide(Steam))))
) {}
