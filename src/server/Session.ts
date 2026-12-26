import * as Domain from "@alchemy.run/domain";
import { Duration, Effect, Layer, Option } from "effect";
import { Cookies, Headers, HttpServerResponse } from "effect/http";

import type { Ids } from "#contracts";
import { CurrentActor, Session, Unauthorized } from "#domain";

import { SESSION_LENGTH, SessionTokens } from "./SessionTokens.ts";

const SESSION_COOKIE = "session";

const cookieOptions = {
  httpOnly: true,
  path: "/",
  sameSite: "strict",
  secure: true,
} as const;

/** A browser sends the cookie; scripts and tests send `Authorization`. */
const tokenOf = (headers: Headers.Headers) =>
  Option.orElse(
    Option.flatMap(Headers.get(headers, "cookie"), (cookie) =>
      Option.fromNullishOr(Cookies.parseHeader(cookie)[SESSION_COOKIE])
    ),
    () =>
      Option.flatMap(Headers.get(headers, "authorization"), (value) =>
        value.startsWith("Bearer ")
          ? Option.some(value.slice("Bearer ".length))
          : Option.none()
      )
  );

export const sessionOf = Effect.fn("Session.sessionOf")(function* (
  headers: Headers.Headers
) {
  const tokens = yield* SessionTokens;
  const maybeToken = tokenOf(headers);

  return Option.isSome(maybeToken)
    ? yield* tokens.verify(maybeToken.value)
    : Option.none();
});

/** A live read left open is judged again when its session expires. */
export const SessionLive = Layer.effect(
  Session,
  Effect.gen(function* () {
    const tokens = yield* SessionTokens;

    return Effect.fn("Session.authenticate")(function* (effect, { headers }) {
      const maybeSession = yield* sessionOf(headers).pipe(
        Effect.provideService(SessionTokens, tokens)
      );

      if (Option.isNone(maybeSession)) {
        return yield* new Unauthorized();
      }

      const { expires, profileId } = maybeSession.value;
      yield* Domain.setExpiry(expires);

      return yield* Effect.provideService(effect, CurrentActor, { profileId });
    });
  })
);

/** Sends a player who has just signed in to the app, with their session. */
export const welcome = Effect.fn("Session.welcome")(function* (
  profileId: Ids.ProfileId
) {
  const tokens = yield* SessionTokens;
  const token = yield* tokens.sign(profileId);

  return HttpServerResponse.redirect("/").pipe(
    HttpServerResponse.setCookieUnsafe(SESSION_COOKIE, token, {
      ...cookieOptions,
      maxAge: Duration.toMillis(SESSION_LENGTH),
    })
  );
});

export const signOut = HttpServerResponse.empty({ status: 204 }).pipe(
  HttpServerResponse.expireCookieUnsafe(SESSION_COOKIE, cookieOptions)
);
