import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare";
import { Layer } from "effect";

import { GuideLive, ServicesLive } from "./App.ts";
import * as D1 from "./D1.ts";

/** One Durable Object per player: it keeps their progress and is its only writer. */
export const Hosting = DomainCloudflare.layerDurableObjects();

/** The app on Cloudflare. Still needs an `HttpClient` to reach Steam. */
export const HostedLive = GuideLive.pipe(
  Layer.provide(Hosting),
  Layer.provideMerge(ServicesLive.pipe(Layer.provide(D1.layer)))
);
