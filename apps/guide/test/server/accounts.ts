import { DatabaseSync } from "node:sqlite";

import { Database } from "@alchemy.run/better-auth";
import { getMigrations } from "better-auth/db/migration";
import { Effect, Layer } from "effect";

export const accountsIn = (database: DatabaseSync) =>
  Layer.succeed(Database, {
    provider: "sqlite",
    runtime: Effect.succeed(database),
  });

/** The tables Better Auth asks for, as in Cloudflare, but in memory. */
export const openAccounts = Effect.promise(async () => {
  const database = new DatabaseSync(":memory:");
  const { runMigrations } = await getMigrations({ database });
  await runMigrations();

  return database;
});

export const InMemoryAccounts = Layer.unwrap(
  Effect.map(openAccounts, accountsIn)
);
