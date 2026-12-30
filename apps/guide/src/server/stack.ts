import * as Cloudflare from "@alchemy.run/cloudflare";
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare";
import * as Alchemy from "alchemy";
import { Effect, Layer } from "effect";

/** Cloudflare, and the Durable Object of each player that the Api hosts. */
export const providers = Layer.mergeAll(
  Cloudflare.providers(),
  DomainCloudflare.providers()
);

/** What is already created, in a folder of this computer. */
export const state = Alchemy.localState();

/** First line of a stack that lets anyone in: it stops any deploy. */
export const onlyOnThisComputer = Effect.flatMap(Alchemy.ALCHEMY_DEV, (dev) =>
  dev ? Effect.void : Effect.die(new Error("Only for alchemy dev"))
);
