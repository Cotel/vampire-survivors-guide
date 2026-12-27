import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect, Layer } from "effect";
import { SecureRandom } from "effect/crypto";

import { GuideLive, makeApp } from "./App.ts";
import * as D1 from "./D1.ts";
import { Hosting } from "./Hosted.ts";
import { LocalAchievements, LocalSteamOpenId } from "./Practice.ts";
import { rehearse, rehearseSessions } from "./Rehearsal.ts";
import * as Sessions from "./Sessions.ts";

rehearse();
void rehearseSessions();

const Live = GuideLive.pipe(
  Layer.provide(Hosting),
  Layer.provideMerge(
    Layer.mergeAll(
      LocalAchievements,
      LocalSteamOpenId,
      Sessions.layerConfig.pipe(Layer.provide(D1.layer)),
      SecureRandom.layerWebCrypto
    )
  )
);

export default class PracticeWorker extends Cloudflare.Worker<PracticeWorker>()(
  "Practice",
  { main: import.meta.url },
  makeApp.pipe(Effect.provide(Live))
) {}
