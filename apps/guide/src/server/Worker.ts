import * as Cloudflare from "@alchemy.run/cloudflare";
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare";
import { Effect, Layer } from "effect";

import { GuideLive, makeApp, ServicesLive } from "./App.ts";
import { rehearse } from "./Rehearsal.ts";

rehearse();

/** One Durable Object per player: it keeps their progress and is its only writer. */
const Hosting = DomainCloudflare.layerDurableObjects();

const Live = GuideLive.pipe(
  Layer.provide(Hosting),
  Layer.provideMerge(ServicesLive)
);

export default class ApiWorker extends Cloudflare.Worker<ApiWorker>()(
  "Api",
  { main: import.meta.url },
  makeApp.pipe(Effect.provide(Live))
) {}
