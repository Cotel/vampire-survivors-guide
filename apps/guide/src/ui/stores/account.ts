import { Effect, Option } from "effect";
import { HttpApiClient } from "effect/http-api";
import { Atom } from "effect/reactivity";

import { Account } from "#contracts";
import { patiently, runtime } from "#ui/lib/client.ts";
import type * as Failure from "#ui/lib/failure.ts";

const readAccount = Effect.fnUntraced(
  function* (get: Atom.AtomContext) {
    const { sessions } = yield* HttpApiClient.make(Account.Api, {
      transformClient: patiently(get),
    });
    const { profileId } = yield* sessions.current({});

    return Option.some(profileId);
  },
  Effect.catchTag("Unauthorized", () => Effect.succeedNone)
);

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
      const { sessions } = yield* HttpApiClient.make(Account.Api);
      yield* sessions.signOut({});
      yield* startOver;
    })
  )
);
