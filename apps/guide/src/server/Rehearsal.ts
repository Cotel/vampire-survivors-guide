import * as Domain from "@alchemy.run/domain";
import { Effect, Layer, Logger } from "effect";
import { SecureRandom } from "effect/crypto";
import { HttpServerRequest } from "effect/http";

import { AchievementSource } from "#domain";

import { GuideLive, makeApp } from "./App.ts";
import { SessionTokens } from "./SessionTokens.ts";
import { SignInRejected, SteamOpenId } from "./SteamOpenId.ts";

/** No secrets and no network, and nobody gets in. */
const Closed = Layer.mergeAll(
  Layer.succeed(AchievementSource, {
    read: () => Effect.succeed({ achieved: [], tracked: [] }),
  }),
  Layer.succeed(SessionTokens, {
    sign: () => Effect.succeed(""),
    verify: () => Effect.succeedNone,
  }),
  Layer.succeed(SteamOpenId, {
    loginUrl: () => "",
    verify: () => Effect.fail(new SignInRejected()),
  }),
  SecureRandom.layerWebCrypto
);

const Rehearsed = GuideLive.pipe(
  Layer.provide(Domain.InMemory),
  Layer.provideMerge(Closed),
  Layer.provideMerge(Logger.layer([]))
);

/**
 * Builds a throwaway app and asks it who is signed in, to have the code warm
 * before the first player arrives: a request has 10 ms of CPU, but loading the
 * Worker has a second of its own. It must stay synchronous and take no random
 * values, which Cloudflare forbids while loading. If it fails, the Worker only
 * starts cold.
 */
export const rehearse = () =>
  Effect.runSyncExit(
    Effect.gen(function* () {
      const { fetch } = yield* makeApp;
      const response = yield* fetch;

      return response.status;
    }).pipe(
      Effect.scoped,
      Effect.provideService(
        HttpServerRequest.HttpServerRequest,
        HttpServerRequest.fromWeb(new Request("http://localhost/api/session"))
      ),
      Effect.provide(Rehearsed)
    )
  );
