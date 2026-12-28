import { Effect, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { Atom } from "effect/reactivity";

import { Account } from "#contracts";
import { runtime } from "#ui/lib/client.ts";
import { startOver } from "#ui/stores/account.ts";

const readSessions = Effect.gen(function* () {
  const client = yield* HttpClient.HttpClient;
  const response = yield* client.get("/api/sessions");

  if (response.status === 401) {
    yield* startOver;
  }

  return yield* HttpClientResponse.filterStatusOk(response).pipe(
    Effect.flatMap(
      HttpClientResponse.schemaBodyJson(Schema.Array(Account.OpenSession))
    )
  );
});

/** Read again each time the player opens the screen. */
export const openSessionsAtom = runtime.atom(readSessions);

/** Kept alive: leaving the screen must not leave the other device signed in. */
export const closeSessionAtom = Atom.keepAlive(
  runtime.fn<string>()(
    Effect.fnUntraced(function* (id, { registry }) {
      const client = yield* HttpClient.HttpClient;
      const response = yield* client.del("/api/sessions", {
        urlParams: { id },
      });

      if (response.status === 401) {
        yield* startOver;
      }

      // Not found: it was already closed from somewhere else.
      if (response.status !== 404) {
        yield* HttpClientResponse.filterStatusOk(response);
      }

      registry.refresh(openSessionsAtom);
    })
  )
);
