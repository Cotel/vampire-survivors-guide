import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";

import { makeApp, SteamLive } from "./App.ts";
import { HostedLive } from "./Hosted.ts";

const Steam = SteamLive.pipe(Layer.provide(FetchHttpClient.layer));

export default class ApiWorker extends Cloudflare.Worker<ApiWorker>()(
  "Api",
  { main: import.meta.url },
  makeApp.pipe(Effect.provide(HostedLive.pipe(Layer.provide(Steam))))
) {}
