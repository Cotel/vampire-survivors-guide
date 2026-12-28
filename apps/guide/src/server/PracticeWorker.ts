import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect, Layer } from "effect";

import { makeApp } from "./App.ts";
import { HostedLive } from "./Hosted.ts";
import { PracticeSteam } from "./Practice.ts";

export default class PracticeWorker extends Cloudflare.Worker<PracticeWorker>()(
  "Practice",
  { main: import.meta.url },
  makeApp.pipe(Effect.provide(HostedLive.pipe(Layer.provide(PracticeSteam))))
) {}
