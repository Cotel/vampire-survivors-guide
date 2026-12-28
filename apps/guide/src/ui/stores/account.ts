import { Effect, Option } from "effect";
import { HttpApiClient } from "effect/http-api";
import { Atom, AtomRegistry } from "effect/reactivity";

import { Account } from "#account";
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

/** The app starts over then: only it knows whether something was left unsaved. */
export const hasSessionEndedAtom = Atom.keepAlive(Atom.make(false));

const startOverIfSignedOut = Effect.fnUntraced(function* ({
  _tag,
}: Failure.Tagged) {
  if (_tag === "Unauthorized") {
    const registry = yield* AtomRegistry.AtomRegistry;
    registry.set(hasSessionEndedAtom, true);
  }

  if (_tag === "NotOwner") {
    yield* startOver;
  }
});

/** The session ended, or another tab signed in with another account. */
export const startOverWhenSignedOut = <
  Success,
  Error extends Failure.Tagged,
  Requirements,
>(
  effect: Effect.Effect<Success, Error, Requirements>
): Effect.Effect<Success, Error, Requirements | AtomRegistry.AtomRegistry> =>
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
