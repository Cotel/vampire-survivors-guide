import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

import { Effect, Layer } from "effect";

import { AccountsDatabase } from "../../src/server/AccountsDatabase.ts";

const migration = new URL(
  "../../migrations/0001_accounts.sql",
  import.meta.url
);

/** The same tables as in Cloudflare, in memory. */
export const openAccounts = () => {
  const database = new DatabaseSync(":memory:");
  database.exec(readFileSync(migration, "utf-8"));

  return database;
};

export const accountsIn = (database: DatabaseSync) =>
  AccountsDatabase.of({ connection: Effect.succeed(database) });

/** For tests and `local.ts`. */
export const InMemoryAccounts = Layer.sync(AccountsDatabase, () =>
  accountsIn(openAccounts())
);
