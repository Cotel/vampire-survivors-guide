import { CloudflareD1 } from "@alchemy.run/better-auth/CloudflareD1";
import type * as Cloudflare from "@alchemy.run/cloudflare";
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare";
import type * as Alchemy from "alchemy";
import { Effect, Layer } from "effect";
import { SecureRandom } from "effect/crypto";

import type { AchievementSource } from "#domain";

import { Accounts, SessionSecret } from "./Accounts.ts";
import { GuideLive, makeApp } from "./App.ts";
import * as Sessions from "./Sessions.ts";
import type { SteamOpenId } from "./SteamOpenId.ts";

/** What the stack gives to the Worker of the Api. */
export interface Resources {
  readonly accounts: Cloudflare.D1.Database;
  readonly sessionSecret: Alchemy.Random;
}

/**
 * The same ones, for the default export of each Worker. That is what Cloudflare
 * runs, with no stack to give them: there they are found by name.
 */
export const boundResources = Effect.all({
  accounts: Accounts,
  sessionSecret: SessionSecret,
});

/** One Durable Object per player: it keeps their progress and is its only writer. */
const Progress = DomainCloudflare.layerDurableObjects();

/**
 * The app on Cloudflare. Each Worker says who answers for Steam, and gives its
 * `HttpClient` only to that: the local database also uses the one around it.
 */
export const makeHostedApp = <Failure, Requirements>(
  { accounts, sessionSecret }: Resources,
  Steam: Layer.Layer<AchievementSource | SteamOpenId, Failure, Requirements>
) => {
  // Better Auth creates and updates its own tables there.
  const SessionsLive = Sessions.layerConfig(sessionSecret).pipe(
    Layer.provide([CloudflareD1(accounts), SecureRandom.layerWebCrypto])
  );

  return makeApp.pipe(
    Effect.provide(
      GuideLive.pipe(
        Layer.provide(Progress),
        Layer.provideMerge(SessionsLive),
        Layer.provide(Steam)
      )
    )
  );
};
