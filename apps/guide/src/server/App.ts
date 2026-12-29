import { Effect, Layer, Option } from "effect";
import {
  Headers,
  HttpRouter,
  HttpServer,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";
import { HttpApiBuilder, HttpApiError } from "effect/http-api";

import { Account } from "#account";
import { Guide, GuideApi, GuideHandlers } from "#domain";

import { AppOrigin } from "./AppOrigin.ts";
import { AuthenticationLive } from "./Authentication.ts";
import * as Sessions from "./Sessions.ts";
import * as SteamOpenId from "./SteamOpenId.ts";
import * as SteamWebApi from "./SteamWebApi.ts";

const unauthorized = () => new HttpApiError.Unauthorized();

const AccountHandlers = HttpApiBuilder.group(
  Account.Api,
  "sessions",
  Effect.fnUntraced(function* (handlers) {
    const sessions = yield* Sessions.Sessions;

    return handlers
      .handle(
        "current",
        Effect.fnUntraced(function* ({ request }) {
          const maybeSession = yield* sessions.find(request.headers);
          const { profileId } = yield* Effect.fromOption(maybeSession).pipe(
            Effect.mapError(unauthorized)
          );

          return { profileId };
        })
      )
      .handle("list", ({ request }) =>
        Effect.mapError(sessions.list(request.headers), unauthorized)
      )
      .handle(
        "close",
        Effect.fnUntraced(function* ({ query, request }) {
          const isClosed = yield* sessions
            .close({ headers: request.headers, id: query.id })
            .pipe(Effect.mapError(unauthorized));

          return yield* isClosed ? Effect.void : new HttpApiError.NotFound();
        })
      )
      .handle(
        "signOut",
        Effect.fnUntraced(function* ({ request }) {
          const cookies = yield* sessions.signOut(request.headers);

          return HttpServerResponse.empty({ status: 204 }).pipe(
            HttpServerResponse.mergeCookies(cookies)
          );
        })
      );
  })
);

/** Browsers name the page that asks, also when it opens a WebSocket. */
const isFromElsewhere = (headers: Headers.Headers, origin: string) =>
  Option.exists(Headers.get(headers, "origin"), (page) => page !== origin);

/** Whatever is not here is a 404, the rest of Better Auth included. */
const Routes = Layer.mergeAll(
  HttpApiBuilder.layer(Account.Api).pipe(Layer.provide(AccountHandlers)),
  HttpRouter.addAll(
    Effect.gen(function* () {
      const api = yield* GuideApi;
      const origin = yield* AppOrigin;
      const { routes } = yield* Sessions.Sessions;
      const rpc = Effect.gen(function* () {
        const { headers } = yield* HttpServerRequest.HttpServerRequest;

        return yield* isFromElsewhere(headers, origin)
          ? Effect.succeed(HttpServerResponse.empty({ status: 403 }))
          : api.fetch;
      });

      return [
        HttpRouter.route("GET", "/api/auth/steam", routes),
        HttpRouter.route("GET", "/api/auth/steam/callback", routes),
        HttpRouter.route("*", "/api/rpc", rpc),
      ];
    })
  )
).pipe(Layer.provide(HttpServer.layerServices));

/** Everything under `/api`. Each host says where the progress is kept. */
export const makeApp = Effect.map(HttpRouter.toHttpEffect(Routes), (fetch) => ({
  fetch,
}));

/** The model and its session check. Still needs a host for its state. */
export const GuideLive = AuthenticationLive.pipe(
  Layer.provideMerge(Guide.layer(GuideHandlers))
);

/** Steam itself. Reads `APP_ORIGIN` and `STEAM_WEB_API_KEY`. */
export const SteamLive = Layer.mergeAll(
  SteamOpenId.layerConfig,
  SteamWebApi.layerConfig
);
