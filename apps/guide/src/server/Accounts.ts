import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";

/** Only accounts and sessions: progress stays in each player's Durable Object. */
export const AccountsDatabase = Cloudflare.D1.Database("Accounts");

/** Signs the session cookies. Replacing it signs everyone out. */
export const SessionSecret = Alchemy.Random("SessionSecret");
