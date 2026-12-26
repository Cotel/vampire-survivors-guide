/**
 * The server on this computer, for development and browser tests:
 * `node src/server/local.ts`. Progress lives in memory and Steam is never
 * asked, so it needs no secrets. Never deploy it: anyone can sign in as anyone.
 *
 * - The Steam sign-in button signs in at once as 76561190000000001.
 * - `GET /api/test-session?profileId=<17 digits>` signs in as any other.
 * - The achievements of a profile ending in 8 are private; in 9, Steam fails.
 */
import { createServer } from "node:http";

import * as Domain from "@alchemy.run/domain";
import { NodeHttpServer, NodeRuntime } from "@effect/platform-node";
import { Config, Effect, Layer, Redacted, Schema } from "effect";
import { SecureRandom } from "effect/crypto";
import { HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http";

import { Ids } from "#contracts";
import {
  AchievementSource,
  SteamProfilePrivate,
  SteamUnavailable,
} from "#domain";

import { GuideLive, makeApp } from "./App.ts";
import { welcome } from "./Session.ts";
import { layerSecret } from "./SessionTokens.ts";
import { SteamOpenId } from "./SteamOpenId.ts";

const player = Ids.ProfileId.make("76561190000000001");

const LocalSteamOpenId = Layer.succeed(SteamOpenId, {
  loginUrl: (state) => `/api/auth/steam/callback?state=${state}`,
  verify: () => Effect.succeed(player),
});

/** `LOCAL_ACHIEVEMENTS`: the API names Steam would give, split by commas. */
const LocalAchievements = Layer.effect(
  AchievementSource,
  Effect.gen(function* () {
    const names = yield* Config.String("LOCAL_ACHIEVEMENTS").pipe(
      Config.withDefault("")
    );
    const achieved = names === "" ? [] : names.split(",");

    return AchievementSource.of({
      read: Effect.fn("LocalAchievements.read")(function* (profileId) {
        if (profileId.endsWith("8")) {
          return yield* new SteamProfilePrivate();
        }

        if (profileId.endsWith("9")) {
          return yield* new SteamUnavailable();
        }

        return { achieved, tracked: achieved };
      }),
    });
  })
);

const testSession = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const { searchParams } = new URL(request.url, "http://localhost");

  return yield* Schema.decodeUnknownEffect(Ids.ProfileId)(
    searchParams.get("profileId")
  ).pipe(
    Effect.flatMap(welcome),
    Effect.catchTag("SchemaError", () =>
      Effect.succeed(HttpServerResponse.empty({ status: 400 }))
    )
  );
});

const Served = Layer.unwrap(
  Effect.map(makeApp, ({ fetch }) =>
    HttpServer.serve()(
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest;
        const isTestSession = request.url.startsWith("/api/test-session?");

        return yield* isTestSession ? testSession : fetch;
      })
    )
  )
);

const LocalServer = Layer.unwrap(
  Effect.map(Config.Port("PORT").pipe(Config.withDefault(8787)), (port) =>
    NodeHttpServer.layer(createServer, { host: "127.0.0.1", port })
  )
);

const Local = HttpServer.withLogAddress(Served).pipe(
  Layer.provide([
    GuideLive.pipe(Layer.provide([LocalAchievements, Domain.InMemory])),
    LocalSteamOpenId,
    SecureRandom.layerWebCrypto,
    LocalServer,
  ]),
  Layer.provide(layerSecret(Redacted.make("only for this computer")))
);

NodeRuntime.runMain(Layer.launch(Local));
