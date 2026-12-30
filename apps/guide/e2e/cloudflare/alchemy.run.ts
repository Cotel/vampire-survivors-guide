import { Stack } from "alchemy";
import { Effect } from "effect";

import { Accounts, SessionSecret } from "../../src/server/Accounts.ts";
import {
  onlyOnThisComputer,
  providers,
  state,
} from "../../src/server/stack.ts";
import { Web } from "../../src/server/Web.ts";
import { SimulatedSteamApi } from "./SimulatedSteamApi.ts";

/** The app with a simulated Steam, for the tests: anyone gets in as anyone. */
export default Stack(
  "VampireSurvivorsGuideTests",
  { providers, state },
  Effect.gen(function* () {
    yield* onlyOnThisComputer;

    const accounts = yield* Accounts;
    const sessionSecret = yield* SessionSecret;

    const api = yield* SimulatedSteamApi({ accounts, sessionSecret });
    const web = yield* Web({ api });

    return { url: web.url };
  })
);
