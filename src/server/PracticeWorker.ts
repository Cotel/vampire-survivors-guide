import * as Cloudflare from "@alchemy.run/cloudflare";
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare";
import { Effect, Layer } from "effect";
import { SecureRandom } from "effect/crypto";

import { GuideLive, makeApp } from "./App.ts";
import { LocalAchievements, LocalSteamOpenId } from "./Practice.ts";
import { rehearse } from "./Rehearsal.ts";
import { layerConfig } from "./SessionTokens.ts";

rehearse();

/** One Durable Object per player: it keeps their progress and is its only writer. */
const Hosting = DomainCloudflare.layerDurableObjects();

const Live = GuideLive.pipe(
  Layer.provide(Hosting),
  Layer.provideMerge(
    Layer.mergeAll(
      LocalAchievements,
      LocalSteamOpenId,
      layerConfig,
      SecureRandom.layerWebCrypto
    )
  )
);

export default class PracticeWorker extends Cloudflare.Worker<PracticeWorker>()(
  "Practice",
  { main: import.meta.url },
  makeApp.pipe(Effect.provide(Live))
) {}
