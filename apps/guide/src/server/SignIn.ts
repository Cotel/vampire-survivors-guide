import { Duration, Effect, Option } from "effect";
import { SecureRandom } from "effect/crypto";
import { Base64Url } from "effect/encoding";
import {
  Cookies,
  Headers,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";

import { Sessions } from "./Sessions.ts";
import { SteamOpenId } from "./SteamOpenId.ts";

const STATE_COOKIE = "steam_state";
const STATE_BYTES = 32;

/** `lax`, because the browser comes back from Steam's own site. */
const cookieOptions = {
  httpOnly: true,
  path: "/api/auth/steam",
  sameSite: "lax",
  secure: true,
} as const;

/** Ties the answer from Steam to the browser that asked for it. */
export const startSignIn = Effect.gen(function* () {
  const random = yield* SecureRandom.SecureRandom;
  const steam = yield* SteamOpenId;
  const bytes = yield* random.randomBytes(STATE_BYTES);
  const state = Base64Url.encode(bytes);

  return HttpServerResponse.redirect(steam.loginUrl(state)).pipe(
    HttpServerResponse.setCookieUnsafe(STATE_COOKIE, state, {
      ...cookieOptions,
      maxAge: Duration.toMillis(Duration.minutes(10)),
    })
  );
});

const failed = (reason: "Rejected" | "Unavailable") =>
  Effect.succeed(HttpServerResponse.redirect(`/?signIn=${reason}`));

export const finishSignIn = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const sessions = yield* Sessions;
  const steam = yield* SteamOpenId;
  const answer = new URL(request.url, "http://localhost").searchParams;
  const maybeState = Option.flatMap(
    Headers.get(request.headers, "cookie"),
    (cookie) => Option.fromNullishOr(Cookies.parseHeader(cookie)[STATE_COOKIE])
  );

  if (Option.isNone(maybeState) || answer.get("state") !== maybeState.value) {
    return yield* failed("Rejected");
  }

  return yield* steam.verify({ answer, state: maybeState.value }).pipe(
    Effect.flatMap((confirmed) =>
      sessions.open({ answer: confirmed, headers: request.headers })
    ),
    Effect.map((cookies) =>
      HttpServerResponse.redirect("/").pipe(
        HttpServerResponse.mergeCookies(cookies)
      )
    ),
    Effect.catchTags({
      SignInRejected: () => failed("Rejected"),
      SignInUnavailable: () => failed("Unavailable"),
    })
  );
}).pipe(
  Effect.map(HttpServerResponse.expireCookieUnsafe(STATE_COOKIE, cookieOptions))
);
