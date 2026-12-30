import { BetterAuth } from "@alchemy.run/better-auth";
import type * as Alchemy from "alchemy";
import type { HttpEffect } from "alchemy/Http";
import { RuntimeContext } from "alchemy/RuntimeContext";
import {
  Context,
  Data,
  Duration,
  Effect,
  Layer,
  Option,
  Schedule,
} from "effect";
import type { Redacted } from "effect";
import { Cookies, HttpServerResponse } from "effect/http";
import type { Headers } from "effect/http";

import { Ids } from "#domain";

import { AppOrigin } from "./AppOrigin.ts";
import { makeSteamPlugin } from "./SteamPlugin.ts";

export interface CurrentSession {
  /** Epoch milliseconds. */
  readonly expires: number;
  readonly profileId: Ids.ProfileId;
}

class StillSignedIn extends Data.TaggedError("StillSignedIn") {}

/** Better Auth could not even start: the database failed. */
class Unanswered extends Data.TaggedError("Unanswered")<{
  readonly cause: unknown;
}> {}

/**
 * Who is signed in. The database is asked every time, so signing out stops the
 * very next request with that cookie.
 */
export class Sessions extends Context.Service<
  Sessions,
  {
    readonly find: (
      headers: Headers.Headers
    ) => Effect.Effect<Option.Option<CurrentSession>>;
    /**
     * Better Auth's own addresses. Serve only the ones the app uses: others
     * give out session tokens or let anyone register.
     */
    readonly routes: HttpEffect;
    /** Closes the session of that browser and gives the cookies that forget it. */
    readonly signOut: (
      headers: Headers.Headers
    ) => Effect.Effect<Cookies.Cookies>;
  }
>()("VampireSurvivorsGuide/Sessions") {}

export interface Settings {
  readonly origin: string;
  readonly secret: Effect.Effect<Redacted.Redacted>;
}

/** All of it can be asked twice. A database that stays down is a 500. */
const persist = <Success, Failure>(
  asking: Effect.Effect<Success, Failure, RuntimeContext>
) =>
  asking.pipe(
    Effect.provide(RuntimeContext.phantom),
    Effect.catchDefect((cause) => Effect.fail(new Unanswered({ cause }))),
    Effect.retry({ schedule: Schedule.exponential("50 millis"), times: 2 }),
    Effect.orDie
  );

const make = Effect.fn("Sessions.make")(function* ({
  origin,
  secret,
}: Settings) {
  const steam = yield* makeSteamPlugin;
  const auth = yield* BetterAuth({
    advanced: {
      defaultCookieAttributes: { sameSite: "strict" },
      ipAddress: { disableIpTracking: true },
      useSecureCookies: true,
    },
    baseURL: origin,
    plugins: [steam],
    secret,
    session: {
      disableSessionRefresh: true,
      expiresIn: Duration.toSeconds(Duration.days(30)),
    },
    telemetry: { enabled: false },
  });

  /** With its token, which must not leave this module. */
  const read = (headers: Headers.Headers) =>
    Effect.map(auth.getSession(new globalThis.Headers(headers)), (found) =>
      Option.fromNullishOr(found?.session)
    );

  const find = Effect.fn("Sessions.find")(function* (headers: Headers.Headers) {
    const maybeSession = yield* persist(read(headers));

    return Option.map(
      maybeSession,
      ({ expiresAt, userId }): CurrentSession => ({
        expires: expiresAt.getTime(),
        profileId: Ids.ProfileId.make(userId),
      })
    );
  });

  const signOut = Effect.fn("Sessions.signOut")(function* (
    headers: Headers.Headers
  ) {
    // The mirrored `auth.api` loses the type of `returnHeaders`.
    const { api } = yield* auth.auth;
    const answer = yield* Effect.tryPromise(
      async () =>
        await api.signOut({
          headers: new globalThis.Headers(headers),
          returnHeaders: true,
        })
    );
    // Better Auth says it went well even when the session stays.
    const maybeSession = yield* read(headers);

    if (Option.isSome(maybeSession)) {
      return yield* new StillSignedIn();
    }

    return Cookies.fromSetCookie(answer.headers.getSetCookie());
  }, persist);

  // A browser on its way in would be left on an empty page.
  const unavailable = HttpServerResponse.redirect("/?signIn=Unavailable");
  const routes = auth.fetch.pipe(
    Effect.map((response) => (response.status >= 500 ? unavailable : response)),
    // Better Auth asks the database before it handles anything, and then dies.
    Effect.catchDefect((defect) =>
      Effect.as(
        Effect.logError("Better Auth did not start", defect),
        unavailable
      )
    ),
    Effect.provide(RuntimeContext.phantom)
  );

  return Sessions.of({
    find,
    routes,
    signOut,
  });
});

export const layer = (settings: Settings) =>
  Layer.effect(Sessions, make(settings));

/** Reads `APP_ORIGIN`, and signs with the secret of the stack. */
export const layerConfig = ({ text }: Alchemy.Random) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const origin = yield* AppOrigin;
      const secret = yield* text;

      return layer({
        origin,
        secret: secret.pipe(Effect.provide(RuntimeContext.phantom)),
      });
    })
  );
