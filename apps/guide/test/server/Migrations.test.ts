import { assert, describe, it } from "@effect/vitest";
import { getMigrations } from "better-auth/db/migration";
import { Effect, Redacted } from "effect";

import { AccountsDatabase } from "../../src/server/AccountsDatabase.ts";
import { makeAuth } from "../../src/server/Sessions.ts";
import { InMemoryAccounts } from "./accounts.ts";

describe("migrations", () => {
  it.effect("leave every table and column Better Auth asks for", () =>
    Effect.gen(function* () {
      const { connection } = yield* AccountsDatabase;
      const database = yield* connection;
      const { options } = makeAuth(
        { origin: "https://guide.test", secret: Redacted.make("unused") },
        database
      );
      const { toBeAdded, toBeCreated } = yield* Effect.promise(
        async () => await getMigrations(options)
      );

      assert.deepStrictEqual(
        { toBeAdded, toBeCreated },
        {
          toBeAdded: [],
          toBeCreated: [],
        }
      );
    }).pipe(Effect.provide(InMemoryAccounts))
  );
});
