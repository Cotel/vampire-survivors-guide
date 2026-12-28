import { CloudflareD1 } from "@alchemy.run/better-auth/CloudflareD1";
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare";
import { Layer } from "effect";
import { SecureRandom } from "effect/crypto";

import { AccountsDatabase } from "./Accounts.ts";
import { GuideLive } from "./App.ts";
import * as Sessions from "./Sessions.ts";

/** One Durable Object per player: it keeps their progress and is its only writer. */
const Progress = DomainCloudflare.layerDurableObjects();

/** Better Auth creates and updates its own tables there. */
const Accounts = Sessions.layerConfig.pipe(
  Layer.provide([CloudflareD1(AccountsDatabase), SecureRandom.layerWebCrypto])
);

/**
 * The app on Cloudflare. Each Worker says who answers for Steam, and gives its
 * `HttpClient` only to that: the local database also uses the one around it.
 */
export const HostedLive = GuideLive.pipe(
  Layer.provide(Progress),
  Layer.provideMerge(Accounts)
);
