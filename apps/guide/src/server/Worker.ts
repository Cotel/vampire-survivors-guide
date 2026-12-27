import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";

import { makeApp } from "./App.ts";
import { HostedLive } from "./Hosted.ts";
import { rehearse, rehearseSessions } from "./Rehearsal.ts";

rehearse();
void rehearseSessions();

const Live = HostedLive.pipe(Layer.provide(FetchHttpClient.layer));

export default class ApiWorker extends Cloudflare.Worker<ApiWorker>()(
  "Api",
  { main: import.meta.url },
  makeApp.pipe(Effect.provide(Live))
) {}
