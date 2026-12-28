import * as Cloudflare from "@alchemy.run/cloudflare";
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare";
import * as Alchemy from "alchemy";
import { Config, Effect, Layer } from "effect";

import { AccountsDatabase, SessionSecret } from "../../src/server/Accounts.ts";
import SimulatedSteamWorker from "./SimulatedSteamWorker.ts";

/**
 * The stack of the app, except for who answers for Steam. For the tests on this
 * computer. Never deploy it: anyone gets in as anyone.
 */
export default Alchemy.Stack(
  "VampireSurvivorsGuideTests",
  {
    providers: Layer.mergeAll(
      Cloudflare.providers(),
      DomainCloudflare.providers()
    ),
    state: Alchemy.localState(),
  },
  Effect.gen(function* () {
    const dev = yield* Alchemy.ALCHEMY_DEV;

    if (!dev) {
      return yield* Effect.die(new Error("Only for alchemy dev"));
    }

    const port = yield* Config.Port("WEB_PORT").pipe(Config.withDefault(8788));
    yield* AccountsDatabase;
    yield* SessionSecret;
    const api = yield* SimulatedSteamWorker;
    const web = yield* Cloudflare.Website.Vite("Web", {
      assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: ["/api/*"],
      },
      dev: { port, strictPort: true },
      env: { API: api },
      main: "src/server/Gateway.ts",
    });

    return { url: web.url.as<string>() };
  })
);
