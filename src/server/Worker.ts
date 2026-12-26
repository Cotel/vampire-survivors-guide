import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Domain from "@alchemy.run/domain";
import { Effect, Layer } from "effect";

import { GuideLive, makeApp, ServicesLive } from "./App.ts";

/**
 * Where progress is kept. In memory it is lost whenever Cloudflare restarts
 * the Worker, so this has to change before the first deploy.
 */
const Hosting = Domain.InMemory;

const Live = GuideLive.pipe(
  Layer.provide(Hosting),
  Layer.provideMerge(ServicesLive)
);

export default class ApiWorker extends Cloudflare.Worker<ApiWorker>()(
  "Api",
  { main: import.meta.url },
  makeApp.pipe(Effect.provide(Live))
) {}
