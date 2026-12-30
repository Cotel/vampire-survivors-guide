import { Stack } from "alchemy";
import { Effect } from "effect";

import { Accounts, SessionSecret } from "./src/server/Accounts.ts";
import { Api } from "./src/server/Api.ts";
import { providers, state } from "./src/server/stack.ts";
import { Web } from "./src/server/Web.ts";

export default Stack(
  "VampireSurvivorsGuide",
  { providers, state },
  Effect.gen(function* () {
    const accounts = yield* Accounts;
    const sessionSecret = yield* SessionSecret;

    const api = yield* Api({ accounts, sessionSecret });
    const web = yield* Web({ api });

    return { url: web.url };
  })
);
