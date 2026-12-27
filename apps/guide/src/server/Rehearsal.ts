import * as Domain from "@alchemy.run/domain";
import { Effect, Layer, Logger, Redacted } from "effect";
import { SecureRandom } from "effect/crypto";
import { Cookies, HttpServerRequest } from "effect/http";

import { AchievementSource } from "#domain";

import { GuideLive, makeApp } from "./App.ts";
import { makeAuth, Sessions } from "./Sessions.ts";
import { SignInRejected, SteamOpenId } from "./SteamOpenId.ts";

/** No secrets and no network, and nobody gets in. */
const Closed = Layer.mergeAll(
  Layer.succeed(AchievementSource, {
    read: () => Effect.succeed({ achieved: [], tracked: [] }),
  }),
  Layer.succeed(Sessions, {
    close: () => Effect.succeed(false),
    find: () => Effect.succeedNone,
    list: () => Effect.succeed([]),
    open: () => Effect.fail(new SignInRejected()),
    signOut: () => Effect.succeed(Cookies.empty),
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

const unreachable = (): never => {
  throw new Error("Nobody is signed in while loading");
};

const Nowhere = {
  batch: unreachable,
  exec: unreachable,
  prepare: unreachable,
};

/**
 * The same for Better Auth, which loads half of itself when first asked. Asking
 * without a cookie reads no database and takes no random values. The Worker
 * does not wait for it, and only starts cold if it fails. True once warm.
 */
export const rehearseSessions = async (): Promise<boolean> => {
  try {
    const { api } = makeAuth(
      {
        origin: "https://localhost",
        secret: Redacted.make("signs nothing: 4kQ9zXv7Lm2Tb8Wc5Rj1Yh6Np3Ds0Fg"),
      },
      Nowhere
    );
    const session = await api.getSession({ headers: new Headers() });

    return session === null;
  } catch {
    return false;
  }
};
