import { betterAuth } from "better-auth";
import { isAPIError } from "better-auth/api";
import {
  Array,
  Config,
  Context,
  Data,
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
  Ref,
  Schedule,
  Schema,
} from "effect";
import { Cookies, Headers } from "effect/http";

import { Ids } from "#contracts";
import type { Account } from "#contracts";

import { AccountsDatabase } from "./AccountsDatabase.ts";
import type { Connection } from "./AccountsDatabase.ts";
import { AppOrigin } from "./AppOrigin.ts";
import { deviceOf } from "./Device.ts";
import { SignInRejected } from "./SteamOpenId.ts";
import type { SteamAnswer } from "./SteamOpenId.ts";
import { steamPlugin } from "./SteamPlugin.ts";

const SESSION_LENGTH = Duration.days(30);
/** Enough to tell the device, and nobody can fill the database with it. */
const USER_AGENT_LIMIT = 512;

export interface CurrentSession {
  /** Epoch milliseconds. */
  readonly expires: number;
  readonly id: string;
  readonly profileId: Ids.ProfileId;
}

/** Nobody is signed in there, or not any more. */
export class SignedOut extends Data.TaggedError("SignedOut") {}

class DatabaseFailed extends Data.TaggedError("DatabaseFailed")<{
  readonly cause: unknown;
}> {}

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
    /** Gives the cookies of the new session. Each answer from Steam opens one. */
    readonly open: (options: {
      readonly answer: SteamAnswer;
      readonly headers: Headers.Headers;
    }) => Effect.Effect<Cookies.Cookies, SignInRejected>;
    /** Closes the session of that browser and gives the cookies that forget it. */
    readonly signOut: (
      headers: Headers.Headers
    ) => Effect.Effect<Cookies.Cookies>;
  }
>()("VampireSurvivorsGuide/Sessions") {}

export interface Settings {
  readonly origin: string;
  readonly secret: Redacted.Redacted;
}

/** Its HTTP handler is never served: only the calls below reach it. */
export const makeAuth = ({ origin, secret }: Settings, database: Connection) =>
  betterAuth({
    advanced: {
      // It would ask the database for all its tables before the first answer.
      // Migrations.test.ts makes that comparison instead.
      database: { validateSchema: false },
      defaultCookieAttributes: { sameSite: "strict" },
      ipAddress: { disableIpTracking: true },
      useSecureCookies: true,
    },
    baseURL: origin,
    database,
    plugins: [steamPlugin],
    secret: Redacted.value(secret),
    session: {
      disableSessionRefresh: true,
      expiresIn: Duration.toSeconds(SESSION_LENGTH),
      // Otherwise a session older than a day could not list the others.
      freshAge: 0,
    },
    telemetry: { enabled: false },
  });

/** The only two headers it needs. */
const headersFor = (headers: Headers.Headers) =>
  new globalThis.Headers({
    cookie: Option.getOrElse(Headers.get(headers, "cookie"), () => ""),
    "user-agent": Option.getOrElse(
      Headers.get(headers, "user-agent"),
      () => ""
    ).slice(0, USER_AGENT_LIMIT),
  });

const cookiesIn = (headers: globalThis.Headers) =>
  Cookies.fromSetCookie(headers.getSetCookie());

/** For what can be asked twice. A database that stays down is a 500. */
const read = <Success>(ask: () => Promise<Success>) =>
  Effect.tryPromise({
    catch: (cause) =>
      isAPIError(cause) && cause.status === "UNAUTHORIZED"
        ? new SignedOut()
        : new DatabaseFailed({ cause }),
    try: ask,
  }).pipe(
    Effect.retry({
      schedule: Schedule.exponential("50 millis"),
      times: 2,
      while: ({ _tag }) => _tag === "DatabaseFailed",
    }),
    Effect.catchTag("DatabaseFailed", Effect.die)
  );

const make = Effect.fn("Sessions.make")(function* (settings: Settings) {
  const database = yield* AccountsDatabase;
  const maybeReady = yield* Ref.make(
    Option.none<ReturnType<typeof makeAuth>["api"]>()
  );

  /**
   * Building it takes longer than asking it, so it is kept, but only once
   * ready: in Cloudflare a request must not wait for what another one started.
   */
  const connect = Effect.gen(function* () {
    const maybeAuth = yield* Ref.get(maybeReady);

    if (Option.isSome(maybeAuth)) {
      return maybeAuth.value;
    }

    const connection = yield* database.connection;
    const auth = makeAuth(settings, connection);
    yield* Effect.promise(async () => await auth.$context);
    yield* Ref.set(maybeReady, Option.some(auth.api));

    return auth.api;
  });

  const find = Effect.fn("Sessions.find")(function* (headers: Headers.Headers) {
    const auth = yield* connect;
    const found = yield* read(
      async () => await auth.getSession({ headers: headersFor(headers) })
    ).pipe(Effect.orDie);

    return Option.map(
      Option.fromNullishOr(found),
      ({ session }): CurrentSession => ({
        expires: session.expiresAt.getTime(),
        id: session.id,
        profileId: Ids.ProfileId.make(session.userId),
      })
    );
  });

  /** With their tokens, which must not leave this module. */
  const findAll = Effect.fn("Sessions.findAll")(function* (
    headers: Headers.Headers
  ) {
    const auth = yield* connect;

    return yield* read(
      async () => await auth.listSessions({ headers: headersFor(headers) })
    );
  });

  const list = Effect.fn("Sessions.list")(function* (headers: Headers.Headers) {
    const maybeCurrent = yield* find(headers);

    if (Option.isNone(maybeCurrent)) {
      return yield* new SignedOut();
    }

    const sessions = yield* findAll(headers);

    return Array.map(sessions, ({ createdAt, id, userAgent }) => ({
      device: deviceOf(userAgent ?? ""),
      id,
      isCurrent: id === maybeCurrent.value.id,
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
    const auth = yield* connect;
    const sessions = yield* findAll(headers);
    const maybeSession = Array.findFirst(
      sessions,
      (session) => session.id === id
    );

    if (Option.isNone(maybeSession)) {
      return false;
    }

    const { token } = maybeSession.value;
    const { status } = yield* read(
      async () =>
        await auth.revokeSession({
          body: { token },
          headers: headersFor(headers),
        })
    );

    return status;
  });

  const open = Effect.fn("Sessions.open")(function* ({
    answer,
    headers,
  }: {
    readonly answer: SteamAnswer;
    readonly headers: Headers.Headers;
  }) {
    const auth = yield* connect;
    const opened = yield* Effect.tryPromise(
      async () =>
        await auth.openSteamSession({
          body: answer,
          headers: headersFor(headers),
          returnHeaders: true,
        })
    ).pipe(Effect.orDie);

    return opened.response.isOpen
      ? cookiesIn(opened.headers)
      : yield* new SignInRejected();
  });

  const signOut = Effect.fn("Sessions.signOut")(function* (
    headers: Headers.Headers
  ) {
    const auth = yield* connect;
    const signedOut = yield* read(
      async () =>
        await auth.signOut({
          headers: headersFor(headers),
          returnHeaders: true,
        })
    ).pipe(Effect.orDie);
    const maybeSession = yield* find(headers);

    // Better Auth keeps quiet when it cannot delete the session.
    return Option.isSome(maybeSession)
      ? yield* Effect.die(new Error("The session is still open"))
      : cookiesIn(signedOut.headers);
  });

  return Sessions.of({ close, find, list, open, signOut });
});

export const layer = (settings: Settings) =>
  Layer.effect(Sessions, make(settings));

/** `SESSION_SECRET`: at least 32 characters. Changing it signs everyone out. */
const sessionSecret = Config.schema(
  Schema.RedactedFromValue(Schema.String.check(Schema.isMinLength(32))),
  "SESSION_SECRET"
);

/** Also reads `APP_ORIGIN`. */
export const layerConfig = Layer.unwrap(
  Effect.gen(function* () {
    const origin = yield* AppOrigin;
    const secret = yield* sessionSecret;

    return layer({ origin, secret });
  })
);
