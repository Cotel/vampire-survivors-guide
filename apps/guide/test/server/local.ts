/**
 * The server on this computer, for development and browser tests:
 * `node test/server/local.ts`. Progress lives in memory and Steam is never
 * asked, so it needs no secrets. Never deploy it: anyone can sign in as anyone.
 * Sessions are Better Auth's own, on an SQLite that is lost when it stops.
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

import { GuideLive, makeApp } from "../../src/server/App.ts";
import {
  LocalAchievements,
  LocalSteamOpenId,
} from "../../src/server/Practice.ts";
import * as Sessions from "../../src/server/Sessions.ts";
import { InMemoryAccounts } from "./accounts.ts";

const testSession = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const random = yield* SecureRandom.SecureRandom;
  const sessions = yield* Sessions.Sessions;
  const { searchParams } = new URL(request.url, "http://localhost");
  const answerId = yield* random.uuidV4();

  return yield* Schema.decodeUnknownEffect(Ids.ProfileId)(
    searchParams.get("profileId")
  ).pipe(
    Effect.flatMap((profileId) =>
      sessions.open({
        answer: { answerId, profileId },
        headers: request.headers,
      })
    ),
    Effect.map((cookies) =>
      HttpServerResponse.redirect("/").pipe(
        HttpServerResponse.mergeCookies(cookies)
      )
    ),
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
  Layer.provide(
    Sessions.layer({
      origin: "http://localhost",
      secret: Redacted.make("only for this computer, and never deployed"),
    })
  ),
  Layer.provide(InMemoryAccounts)
);

NodeRuntime.runMain(Layer.launch(Local));
