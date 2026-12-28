import { BetterAuth } from "@alchemy.run/better-auth";
import type { BetterAuthApiError } from "@alchemy.run/better-auth";
import type { HttpEffect } from "alchemy/Http";
import { RuntimeContext } from "alchemy/RuntimeContext";
import {
  Array,
  Context,
  Data,
  Duration,
  Effect,
  Layer,
  Option,
  Predicate,
  Schedule,
} from "effect";
import type { Redacted } from "effect";
import { Cookies, HttpServerResponse } from "effect/http";
import type { Headers } from "effect/http";

import type { Account } from "#account";
import { Ids } from "#domain";

import { SessionSecret } from "./Accounts.ts";
import { AppOrigin } from "./AppOrigin.ts";
import { deviceOf } from "./Device.ts";
import { makeSteamPlugin } from "./SteamPlugin.ts";

export interface CurrentSession {
  /** Epoch milliseconds. */
  readonly expires: number;
  readonly id: string;
  readonly profileId: Ids.ProfileId;
}

/** Nobody is signed in there, or not any more. */
export class SignedOut extends Data.TaggedError("SignedOut") {}

/**
 * Who is signed in and where. The database is asked every time, so closing a
 * session stops the very next request.
 */
export class Sessions extends Context.Service<
  Sessions,
  {
    /** False when the player has no such session. */
    readonly close: (options: {
      readonly headers: Headers.Headers;
      readonly id: string;
    }) => Effect.Effect<boolean, SignedOut>;
    readonly find: (
      headers: Headers.Headers
    ) => Effect.Effect<Option.Option<CurrentSession>>;
    readonly list: (
      headers: Headers.Headers
    ) => Effect.Effect<readonly Account.OpenSession[], SignedOut>;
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

/** The database did not answer Better Auth, or not for long enough. */
class Unanswered extends Data.TaggedError("Unanswered")<{
  readonly cause: unknown;
}> {}

/**
 * Better Auth reports a database that fails as a 500, as whatever the database
 * threw, or as a 401 when it was finding out who asks. So a 401 signs nobody
 * out here: only looking for the session and not finding it does.
 */
const ask = <Success>(
  asking: Effect.Effect<Success, BetterAuthApiError, RuntimeContext>
) =>
  asking.pipe(
    Effect.provide(RuntimeContext.phantom),
    Effect.catchDefect((cause) => Effect.fail(new Unanswered({ cause }))),
    Effect.catchTag("BetterAuthApiError", (refusal) =>
      refusal.statusCode === 401 || refusal.statusCode >= 500
        ? Effect.fail(new Unanswered({ cause: refusal }))
        : Effect.die(refusal)
    )
  );

/** All of it can be asked twice. A database that stays down is a 500. */
const persist = <Success, Failure>(
  asking: Effect.Effect<Success, Failure | Unanswered>
) =>
  asking.pipe(
    Effect.retry({
      schedule: Schedule.exponential("50 millis"),
      times: 2,
      while: Predicate.isTagged("Unanswered"),
    }),
    Effect.catchTag("Unanswered", Effect.die)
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
      // Otherwise the devices can only be listed the day the session opens.
      freshAge: 0,
    },
    telemetry: { enabled: false },
  });
  const context = auth.auth.pipe(
    Effect.flatMap(({ $context }) =>
      Effect.promise(async () => await $context)
    ),
    Effect.provide(RuntimeContext.phantom)
  );

  /** With its token, which must not leave this module. */
  const read = (headers: Headers.Headers) =>
    ask(auth.getSession(new globalThis.Headers(headers))).pipe(
      Effect.map((found) => Option.fromNullishOr(found?.session))
    );

  const readCurrent = Effect.fnUntraced(function* (headers: Headers.Headers) {
    const maybeCurrent = yield* read(headers);

    return yield* Effect.mapError(
      Effect.fromOption(maybeCurrent),
      () => new SignedOut()
    );
  });

  /** With their tokens too. */
  const readAll = Effect.fnUntraced(function* (headers: Headers.Headers) {
    const { id: currentId } = yield* readCurrent(headers);
    const sessions = yield* ask(
      auth.api.listSessions({ headers: new globalThis.Headers(headers) })
    );

    return { currentId, sessions };
  }, persist);

  /** Of the same player as those headers: Better Auth ignores any other. */
  const revoke = Effect.fnUntraced(function* (
    headers: Headers.Headers,
    token: string
  ) {
    yield* readCurrent(headers);
    yield* ask(
      auth.api.revokeSession({
        body: { token },
        headers: new globalThis.Headers(headers),
      })
    ).pipe(
      Effect.filterOrFail(
        ({ status }) => status,
        () => new Unanswered({ cause: "The session is still open" })
      )
    );
  }, persist);

  const find = Effect.fn("Sessions.find")(function* (headers: Headers.Headers) {
    const maybeSession = yield* persist(read(headers));

    return Option.map(
      maybeSession,
      ({ expiresAt, id, userId }): CurrentSession => ({
        expires: expiresAt.getTime(),
        id,
        profileId: Ids.ProfileId.make(userId),
      })
    );
  });

  const list = Effect.fn("Sessions.list")(function* (headers: Headers.Headers) {
    const { currentId, sessions } = yield* readAll(headers);

    return Array.map(sessions, ({ createdAt, id, userAgent }) => ({
      device: deviceOf(userAgent ?? ""),
      id,
      isCurrent: id === currentId,
      openedAt: createdAt.toISOString(),
    }));
  });

  const close = Effect.fn("Sessions.close")(function* ({
    headers,
    id,
  }: {
    readonly headers: Headers.Headers;
    readonly id: string;
  }) {
    const { sessions } = yield* readAll(headers);
    const maybeSession = Array.findFirst(
      sessions,
      (session) => session.id === id
    );

    if (Option.isNone(maybeSession)) {
      return false;
    }

    yield* revoke(headers, maybeSession.value.token);

    return true;
  });

  // Better Auth's own sign-out says it went well even when the session stays.
  const signOut = Effect.fn("Sessions.signOut")(function* (
    headers: Headers.Headers
  ) {
    yield* readCurrent(headers).pipe(
      persist,
      Effect.flatMap(({ token }) => revoke(headers, token)),
      Effect.catchTag("SignedOut", () => Effect.void)
    );

    const { authCookies } = yield* context;
    const { attributes, name } = authCookies.sessionToken;

    return Cookies.expireCookieUnsafe(Cookies.empty, name, {
      httpOnly: true,
      path: attributes.path ?? "/",
      sameSite: "strict",
      secure: true,
    });
  });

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
    close,
    find,
    list,
    routes,
    signOut,
  });
});

export const layer = (settings: Settings) =>
  Layer.effect(Sessions, make(settings));

/** Reads `APP_ORIGIN`, and signs with the secret of the stack. */
export const layerConfig = Layer.unwrap(
  Effect.gen(function* () {
    const origin = yield* AppOrigin;
    const { text } = yield* SessionSecret;
    const secret = yield* text;

    return layer({
      origin,
      secret: secret.pipe(Effect.provide(RuntimeContext.phantom)),
    });
  })
);
