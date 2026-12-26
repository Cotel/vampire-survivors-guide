import { Effect, Layer, Option } from "effect";
import { SecureRandom } from "effect/crypto";
import {
  FetchHttpClient,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";

import { Guide, GuideApi, GuideHandlers } from "#domain";

import { SessionLive, sessionOf, signOut } from "./Session.ts";
import * as SessionTokens from "./SessionTokens.ts";
import { finishSignIn, startSignIn } from "./SignIn.ts";
import * as SteamOpenId from "./SteamOpenId.ts";
import * as SteamWebApi from "./SteamWebApi.ts";

const notFound = HttpServerResponse.empty({ status: 404 });

const currentSession = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const maybeSession = yield* sessionOf(request.headers);

  return Option.match(maybeSession, {
    onNone: () => HttpServerResponse.empty({ status: 401 }),
    onSome: ({ profileId }) => HttpServerResponse.jsonUnsafe({ profileId }),
  });
});

const routes = {
  "DELETE /api/session": Effect.succeed(signOut),
  "GET /api/auth/steam": startSignIn,
  "GET /api/auth/steam/callback": finishSignIn,
  "GET /api/session": currentSession,
};

const isRoute = (route: string): route is keyof typeof routes =>
  Object.hasOwn(routes, route);

/** Everything under `/api`. Each host says where the progress is kept. */
export const makeApp = Effect.gen(function* () {
  const api = yield* GuideApi;
  const services = yield* Effect.context<
    | SecureRandom.SecureRandom
    | SessionTokens.SessionTokens
    | SteamOpenId.SteamOpenId
  >();

  const fetch = Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const { pathname } = new URL(request.url, "http://localhost");
    const route = `${request.method} ${pathname}`;

    // The client adds a slash to the address it is given.
    if (pathname === "/api/rpc" || pathname === "/api/rpc/") {
      return yield* api.fetch;
    }

    return isRoute(route) ? yield* routes[route] : notFound;
  }).pipe(Effect.provide(services));

  return { fetch };
});

/** The model and its session check. Still needs a host for its state. */
export const GuideLive = SessionLive.pipe(
  Layer.provideMerge(Guide.layer(GuideHandlers))
);

/** Reads `APP_ORIGIN`, `SESSION_SECRET` and `STEAM_WEB_API_KEY`. */
export const ServicesLive = Layer.mergeAll(
  SessionTokens.layerConfig,
  SteamOpenId.layerConfig,
  SteamWebApi.layerConfig,
  SecureRandom.layerWebCrypto
).pipe(Layer.provide(FetchHttpClient.layer));
