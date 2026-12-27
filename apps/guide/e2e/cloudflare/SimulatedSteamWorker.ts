import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect, Layer } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { makeApp } from "../../src/server/App.ts";
import { HostedLive } from "../../src/server/Hosted.ts";
import { rehearse, rehearseSessions } from "../../src/server/Rehearsal.ts";
import { confirmAnswer } from "../../src/server/testing/steam.ts";

rehearse();
void rehearseSessions();

/** Confirms the answers the tests sign, and knows no achievements. */
const SimulatedSteam = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request) =>
    Effect.succeed(
      HttpClientResponse.fromWeb(
        request,
        request.url.endsWith("/openid/login")
          ? confirmAnswer(request)
          : new Response(null, { status: 403 })
      )
    )
  )
);

/**
 * The deployed Worker in everything but who answers for Steam: anyone gets in
 * as anyone. Only the stack of these tests names it.
 */
export default class SimulatedSteamWorker extends Cloudflare.Worker<SimulatedSteamWorker>()(
  "SimulatedSteam",
  { main: import.meta.url },
  makeApp.pipe(Effect.provide(HostedLive.pipe(Layer.provide(SimulatedSteam))))
) {}
