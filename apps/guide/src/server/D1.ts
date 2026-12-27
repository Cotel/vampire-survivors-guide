import * as Cloudflare from "@alchemy.run/cloudflare";
import { RuntimeContext } from "alchemy/RuntimeContext";
import { Effect, Layer } from "effect";

import { AccountsDatabase } from "./AccountsDatabase.ts";

/** Only accounts and sessions: progress stays in each player's Durable Object. */
const Accounts = Cloudflare.D1.Database("Accounts", {
  migrations: "./migrations",
});

export const layer = Layer.effect(
  AccountsDatabase,
  Effect.gen(function* () {
    const database = yield* Accounts;
    const { raw } = yield* Cloudflare.D1.QueryDatabase(database);

    return AccountsDatabase.of({
      connection: raw.pipe(Effect.provide(RuntimeContext.phantom)),
    });
  })
).pipe(Layer.provide(Cloudflare.D1.QueryDatabaseBinding));
