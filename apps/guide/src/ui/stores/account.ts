import { Effect, Option, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { Atom } from "effect/reactivity";

import { Ids } from "#contracts";
import { getPatiently, runtime } from "#ui/lib/client.ts";
import type * as Failure from "#ui/lib/failure.ts";

const Account = Schema.Struct({ profileId: Ids.ProfileId });

const readAccount = Effect.fnUntraced(function* (get: Atom.AtomContext) {
  const response = yield* getPatiently(get, "/api/session");

  if (response.status === 401) {
    return Option.none<Ids.ProfileId>();
  }

  const { profileId } = yield* HttpClientResponse.filterStatusOk(response).pipe(
    Effect.flatMap(HttpClientResponse.schemaBodyJson(Account))
  );

  return Option.some(profileId);
});

export const accountAtom = Atom.keepAlive(runtime.atom(readAccount));

/** Loading the page again is what leaves nothing of the previous account behind. */
export const startOver = Effect.sync(() => {
  window.location.assign("/");
});

const startOverIfSignedOut = ({ _tag }: Failure.Tagged) =>
  _tag === "Unauthorized" || _tag === "NotOwner" ? startOver : Effect.void;

/** The session ended, or another tab signed in with another account. */
export const startOverWhenSignedOut = <
  Success,
  Error extends Failure.Tagged,
  Requirements,
>(
  effect: Effect.Effect<Success, Error, Requirements>
): Effect.Effect<Success, Error, Requirements> =>
  Effect.tapError(effect, startOverIfSignedOut);

/** Kept alive: leaving the screen must not leave the player signed in. */
export const signOutAtom = Atom.keepAlive(
  runtime.fn(
    Effect.fn("Account.signOut")(function* () {
      const client = yield* HttpClient.HttpClient;
      const response = yield* client.del("/api/session");
      yield* HttpClientResponse.filterStatusOk(response);
      yield* startOver;
    })
  )
);
