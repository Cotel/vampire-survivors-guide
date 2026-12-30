import { Stack } from "alchemy";
import { Effect } from "effect";

import { Accounts, SessionSecret } from "./src/server/Accounts.ts";
import { PracticeApi } from "./src/server/PracticeApi.ts";
import { onlyOnThisComputer, providers, state } from "./src/server/stack.ts";
import { Web } from "./src/server/Web.ts";

/** The app without Steam: anyone gets in as the same player. */
export default Stack(
  "VampireSurvivorsGuide",
  { providers, state },
  Effect.gen(function* () {
    yield* onlyOnThisComputer;

    const accounts = yield* Accounts;
    const sessionSecret = yield* SessionSecret;

    const api = yield* PracticeApi({ accounts, sessionSecret });
    const web = yield* Web({ api });

    return { url: web.url };
  })
);
