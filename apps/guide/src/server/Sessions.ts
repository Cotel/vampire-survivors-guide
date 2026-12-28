import { BetterAuth } from "@alchemy.run/better-auth";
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
  Schedule,
} from "effect";
import type { Redacted } from "effect";
import { Cookies, HttpServerResponse } from "effect/http";
import type { Headers } from "effect/http";

import { Ids } from "#contracts";
import type { Account } from "#contracts";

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

/** All of it can be asked twice. A database that stays down is a 500. */
const persist = <Success, Failure>(asking: Effect.Effect<Success, Failure>) =>
  asking.pipe(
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
  const context = auth.auth.pipe(
    Effect.flatMap(({ $context }) =>
      Effect.promise(async () => await $context)
    ),
    Effect.provide(RuntimeContext.phantom)
  );

  /** With its token, which must not leave this module. */
  const read = (headers: Headers.Headers) =>
    auth.getSession(new globalThis.Headers(headers)).pipe(
      Effect.provide(RuntimeContext.phantom),
      persist,
      Effect.map((found) => Option.fromNullishOr(found?.session))
    );

  /** With their tokens too. */
  const readAll = Effect.fnUntraced(function* (headers: Headers.Headers) {
    const maybeCurrent = yield* read(headers);

    if (Option.isNone(maybeCurrent)) {
      return yield* new SignedOut();
    }

    const { id: currentId, userId } = maybeCurrent.value;
    const { internalAdapter } = yield* context;
    const sessions = yield* persist(
      Effect.tryPromise(
        async () =>
          await internalAdapter.listSessions(userId, {
            onlyActiveSessions: true,
          })
      )
    );

    return { currentId, sessions };
  });

  const remove = Effect.fnUntraced(function* (token: string) {
    const { internalAdapter } = yield* context;
    yield* persist(
      Effect.tryPromise(async () => {
        await internalAdapter.deleteSession(token);
      })
    );
  });

  const find = Effect.fn("Sessions.find")(function* (headers: Headers.Headers) {
    const maybeSession = yield* read(headers);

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

    yield* remove(maybeSession.value.token);

    return true;
  });

  // Better Auth's own sign-out says it went well even when the session stays.
  const signOut = Effect.fn("Sessions.signOut")(function* (
    headers: Headers.Headers
  ) {
    const maybeSession = yield* read(headers);

    if (Option.isSome(maybeSession)) {
      yield* remove(maybeSession.value.token);
    }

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
