import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";

import { SteamLive } from "./App.ts";
import { boundResources, makeHostedApp } from "./Hosted.ts";
import type { Resources } from "./Hosted.ts";

const Steam = SteamLive.pipe(Layer.provide(FetchHttpClient.layer));

/** Everything under `/api`, and the progress of each player. */
export const Api = (resources: Resources) =>
  Cloudflare.Worker(
    "Api",
    { main: import.meta.url },
    makeHostedApp(resources, Steam)
  );

export default Effect.flatMap(boundResources, Api);
