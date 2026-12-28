import { Effect } from "effect";
import { HttpApiClient } from "effect/http-api";
import { Atom } from "effect/reactivity";

import { Account } from "#contracts";
import { runtime } from "#ui/lib/client.ts";
import { startOverWhenSignedOut } from "#ui/stores/account.ts";

const readSessions = Effect.gen(function* () {
  const { sessions } = yield* HttpApiClient.make(Account.Api);

  return yield* sessions.list({});
}).pipe(startOverWhenSignedOut);

/** Read again each time the player opens the screen. */
export const openSessionsAtom = runtime.atom(readSessions);

/** Kept alive: leaving the screen must not leave the other device signed in. */
export const closeSessionAtom = Atom.keepAlive(
  runtime.fn<string>()(
    Effect.fnUntraced(function* (id, { registry }) {
      const { sessions } = yield* HttpApiClient.make(Account.Api);
      yield* sessions.close({ query: { id } }).pipe(
        // It was already closed from somewhere else.
        Effect.catchTag("NotFound", () => Effect.void)
      );
      registry.refresh(openSessionsAtom);
    }, startOverWhenSignedOut)
  )
);
