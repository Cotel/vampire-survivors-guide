import type { AuthContext, BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { DateTime, Duration, Effect, Option } from "effect";
import { SecureRandom } from "effect/crypto";
import { Base64Url } from "effect/encoding";

import type { Ids } from "#contracts";

import { ANSWER_LIFETIME, SignInRejected, SteamOpenId } from "./SteamOpenId.ts";
import type { SteamAnswer } from "./SteamOpenId.ts";

const STATE_COOKIE = "steam_state";
const STATE_BYTES = 32;
const STATE_LIFETIME = Duration.minutes(10);
/** Enough to tell the device, and nobody can fill the database with it. */
const USER_AGENT_LIMIT = 512;

/** `lax`, because the browser comes back from Steam's own site. */
const stateCookie = {
  httpOnly: true,
  path: "/api/auth/steam",
  sameSite: "lax",
  secure: true,
} as const;

/** Only tidies up: an expired row opens nothing, so failing stops nobody. */
const deleteExpired = (adapter: AuthContext["adapter"], now: Date) =>
  Effect.forEach(
    ["session", "verification"],
    (model) =>
      Effect.tryPromise(
        async () =>
          await adapter.deleteMany({
            model,
            where: [{ field: "expiresAt", operator: "lt", value: now }],
          })
      ).pipe(
        Effect.catch(({ cause }) =>
          Effect.logWarning("Expired rows were not deleted", cause)
        )
      ),
    { discard: true }
  );

/** Of two first sign-ins at once only one writes it, and both go on with it. */
const ensureUser = Effect.fnUntraced(function* (
  { adapter, internalAdapter }: AuthContext,
  profileId: Ids.ProfileId
) {
  const find = Effect.tryPromise(
    async () => await internalAdapter.findUserById(profileId)
  ).pipe(Effect.map(Option.fromNullishOr));
  const maybeUser = yield* find;

  if (Option.isSome(maybeUser)) {
    return maybeUser.value;
  }

  const now = yield* DateTime.nowAsDate;
  const user = {
    createdAt: now,
    // Steam gives no address, and Better Auth wants one that is unique.
    email: `${profileId}@steam.invalid`,
    emailVerified: false,
    // The key of the player's progress, so no table has to join them.
    id: profileId,
    name: profileId,
    updatedAt: now,
  };

  return yield* Effect.tryPromise(
    async () =>
      await adapter.create({ data: user, forceAllowId: true, model: "user" })
  ).pipe(
    Effect.as(user),
    Effect.catch((error) =>
      Effect.flatMap(
        find,
        Option.match({
          onNone: () => Effect.fail(error),
          onSome: Effect.succeed,
        })
      )
    )
  );
});

/** Opens a session for a player Steam has already confirmed, once per answer. */
const openSession = Effect.fnUntraced(function* (
  auth: AuthContext,
  {
    answer: { answerId, profileId },
    userAgent,
  }: { readonly answer: SteamAnswer; readonly userAgent: string }
) {
  const now = yield* DateTime.now;
  yield* deleteExpired(auth.adapter, DateTime.toDateUtc(now));
  const isFirstUse = yield* Effect.tryPromise(
    async () =>
      await auth.internalAdapter.reserveVerificationValue({
        expiresAt: DateTime.toDateUtc(
          DateTime.addDuration(now, ANSWER_LIFETIME)
        ),
        identifier: `steam:${answerId}`,
        value: profileId,
      })
  );

  if (!isFirstUse) {
    return yield* new SignInRejected();
  }

  const user = yield* ensureUser(auth, profileId);
  const session = yield* Effect.tryPromise(
    async () =>
      await auth.internalAdapter.createSession(profileId, false, {
        userAgent: userAgent.slice(0, USER_AGENT_LIMIT),
      })
  );

  return { session, user };
});

/**
 * Signs in with Steam, which speaks OpenID 2.0: Better Auth only knows the
 * later versions. The browser goes to `/steam` and comes back to its callback.
 */
export const makeSteamPlugin = Effect.gen(function* () {
  const random = yield* SecureRandom.SecureRandom;
  const steam = yield* SteamOpenId;
  const services = yield* Effect.context();
  const run = Effect.runPromiseWith(services);

  return {
    endpoints: {
      signInSteam: createAuthEndpoint(
        "/steam",
        { method: "GET" },
        async (request) => {
          const bytes = await run(random.randomBytes(STATE_BYTES));
          const state = Base64Url.encode(bytes);
          // Ties the answer from Steam to the browser that asked for it.
          request.setCookie(STATE_COOKIE, state, {
            ...stateCookie,
            maxAge: Duration.toSeconds(STATE_LIFETIME),
          });

          throw request.redirect(steam.loginUrl(state));
        }
      ),
      steamCallback: createAuthEndpoint(
        "/steam/callback",
        { method: "GET", requireRequest: true },
        async (request) => {
          const state = request.getCookie(STATE_COOKIE);
          const answer = new URL(request.request.url).searchParams;
          request.setCookie(STATE_COOKIE, "", { ...stateCookie, maxAge: 0 });

          const place = await run(
            Effect.gen(function* () {
              if (state === null || answer.get("state") !== state) {
                return yield* new SignInRejected();
              }

              const confirmed = yield* steam.verify({ answer, state });
              const opened = yield* openSession(request.context, {
                answer: confirmed,
                userAgent: request.getHeader("user-agent") ?? "",
              });
              yield* Effect.tryPromise(async () => {
                await setSessionCookie(request, opened);
              });

              return "/";
            }).pipe(
              Effect.catchTags({
                SignInRejected: () => Effect.succeed("/?signIn=Rejected"),
                SignInUnavailable: () => Effect.succeed("/?signIn=Unavailable"),
              })
            )
          );

          throw request.redirect(place);
        }
      ),
    },
    id: "steam",
  } satisfies BetterAuthPlugin;
});
