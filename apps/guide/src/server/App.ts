import { Array, Effect, Layer, Option } from "effect";
import { SecureRandom } from "effect/crypto";
import { HttpServerRequest, HttpServerResponse } from "effect/http";

import { Guide, GuideApi, GuideHandlers } from "#domain";

import { SessionLive } from "./Session.ts";
import * as Sessions from "./Sessions.ts";
import { finishSignIn, startSignIn } from "./SignIn.ts";
import * as SteamOpenId from "./SteamOpenId.ts";
import * as SteamWebApi from "./SteamWebApi.ts";

const notFound = HttpServerResponse.empty({ status: 404 });

const unauthorized = HttpServerResponse.empty({ status: 401 });

const currentSession = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const sessions = yield* Sessions.Sessions;
  const maybeSession = yield* sessions.find(request.headers);

  return Option.match(maybeSession, {
    onNone: () => unauthorized,
    onSome: ({ profileId }) => HttpServerResponse.jsonUnsafe({ profileId }),
  });
});

const signOut = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const sessions = yield* Sessions.Sessions;
  const cookies = yield* sessions.signOut(request.headers);

  return HttpServerResponse.empty({ status: 204 }).pipe(
    HttpServerResponse.mergeCookies(cookies)
  );
});

const listSessions = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const sessions = yield* Sessions.Sessions;
  const open = yield* sessions.list(request.headers);

  // Whoever asks with a session has at least that one.
  return Array.isReadonlyArrayEmpty(open)
    ? unauthorized
    : HttpServerResponse.jsonUnsafe(open);
});

/** `?id=` names one of the player's own sessions. */
const closeSession = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const sessions = yield* Sessions.Sessions;
  const { searchParams } = new URL(request.url, "http://localhost");
  const maybeSession = yield* sessions.find(request.headers);

  if (Option.isNone(maybeSession)) {
    return unauthorized;
  }

  const isClosed = yield* sessions.close({
    headers: request.headers,
    id: searchParams.get("id") ?? "",
  });

  return isClosed ? HttpServerResponse.empty({ status: 204 }) : notFound;
});

const routes = {
  "DELETE /api/session": signOut,
  "DELETE /api/sessions": closeSession,
  "GET /api/auth/steam": startSignIn,
  "GET /api/auth/steam/callback": finishSignIn,
  "GET /api/session": currentSession,
  "GET /api/sessions": listSessions,
};

const isRoute = (route: string): route is keyof typeof routes =>
  Object.hasOwn(routes, route);

/** Everything under `/api`. Each host says where the progress is kept. */
export const makeApp = Effect.gen(function* () {
  const api = yield* GuideApi;
  const services = yield* Effect.context<
    SecureRandom.SecureRandom | Sessions.Sessions | SteamOpenId.SteamOpenId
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

/**
 * Reads `APP_ORIGIN`, `SESSION_SECRET` and `STEAM_WEB_API_KEY`. Each host says
 * where accounts are kept and how Steam is reached.
 */
export const ServicesLive = Layer.mergeAll(
  Sessions.layerConfig,
  SteamOpenId.layerConfig,
  SteamWebApi.layerConfig,
  SecureRandom.layerWebCrypto
);
