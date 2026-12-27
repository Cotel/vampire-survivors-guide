import type { DatabaseSync } from "node:sqlite";

import type { D1 } from "@alchemy.run/cloudflare";
import { Context } from "effect";
import type { Effect } from "effect";

/** D1 in Cloudflare; Node's own SQLite on this computer. */
export type Connection =
  | DatabaseSync
  | Pick<
      Effect.Success<D1.QueryDatabaseClient["raw"]>,
      "batch" | "exec" | "prepare"
    >;

/** Where accounts and sessions are kept. Each host brings its own SQLite. */
export class AccountsDatabase extends Context.Service<
  AccountsDatabase,
  { readonly connection: Effect.Effect<Connection> }
>()("VampireSurvivorsGuide/AccountsDatabase") {}
