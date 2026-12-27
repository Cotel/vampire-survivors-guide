import type { AuthContext, BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { DateTime, Effect, Schema } from "effect";

import { Ids } from "#contracts";

import { ANSWER_LIFETIME } from "./SteamOpenId.ts";

type Adapter = AuthContext["adapter"];

interface Row {
  readonly data: { readonly id: string } & Readonly<
    globalThis.Record<string, unknown>
  >;
  readonly model: string;
}

/**
 * True when this call is the one that wrote the row. Its id is known before
 * writing, so of two at once only one wins, and one left half done is finished
 * by the next.
 */
const insertOnce = Effect.fnUntraced(function* (
  adapter: Adapter,
  { data, model }: Row
) {
  const exists = Effect.tryPromise(
    async () =>
      await adapter.findOne({ model, where: [{ field: "id", value: data.id }] })
  ).pipe(Effect.map((row) => row !== null));

  if (yield* exists) {
    return false;
  }

  return yield* Effect.tryPromise(
    async () => await adapter.create({ data, forceAllowId: true, model })
  ).pipe(
    Effect.as(true),
    Effect.catch((error) =>
      Effect.flatMap(exists, (isThere) =>
        isThere ? Effect.succeed(false) : Effect.fail(error)
      )
    )
  );
});

const deleteExpired = (adapter: Adapter, now: Date) =>
  Effect.forEach(
    ["session", "steamAnswer"],
    (model) =>
      Effect.tryPromise(
        async () =>
          await adapter.deleteMany({
            model,
            where: [{ field: "expiresAt", operator: "lt", value: now }],
          })
      ),
    { discard: true }
  );

const Answer = Schema.Struct({
  answerId: Schema.String,
  profileId: Ids.ProfileId,
});

/**
 * Opens the session of a player Steam has already confirmed. Better Auth knows
 * no OpenID 2.0. The endpoint has no address: only our own code can call it.
 */
export const steamPlugin = {
  endpoints: {
    openSteamSession: createAuthEndpoint.serverOnly(
      {
        body: Schema.toStandardSchemaV1(Answer),
        method: "POST",
        requireHeaders: true,
      },
      async (context) =>
        await Effect.gen(function* () {
          const { answerId, profileId } = context.body;
          const { adapter, internalAdapter } = context.context;
          const now = yield* DateTime.now;
          const at = DateTime.toDateUtc(now);
          yield* deleteExpired(adapter, at);

          const isFirstUse = yield* insertOnce(adapter, {
            data: {
              expiresAt: DateTime.toDateUtc(
                DateTime.addDuration(now, ANSWER_LIFETIME)
              ),
              id: answerId,
            },
            model: "steamAnswer",
          });

          if (!isFirstUse) {
            return { isOpen: false };
          }

          const user = {
            createdAt: at,
            // Steam gives no address, and Better Auth wants one that is unique.
            email: `${profileId}@steam.invalid`,
            emailVerified: false,
            // The key of the player's progress, so no table has to join them.
            id: profileId,
            name: profileId,
            updatedAt: at,
          };
          yield* insertOnce(adapter, { data: user, model: "user" });
          yield* insertOnce(adapter, {
            data: {
              accountId: profileId,
              createdAt: at,
              id: `steam:${profileId}`,
              providerId: "steam",
              updatedAt: at,
              userId: profileId,
            },
            model: "account",
          });
          const session = yield* Effect.tryPromise(
            async () => await internalAdapter.createSession(profileId)
          );
          yield* Effect.tryPromise(async () => {
            await setSessionCookie(context, { session, user });
          });

          return { isOpen: true };
        }).pipe(Effect.runPromise)
    ),
  },
  id: "steam",
  schema: {
    steamAnswer: {
      fields: { expiresAt: { index: true, required: true, type: "date" } },
    },
  },
} satisfies BetterAuthPlugin;
