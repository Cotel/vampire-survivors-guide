import * as Cloudflare from "@alchemy.run/cloudflare";
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare";
import * as Alchemy from "alchemy";
import { Config, Effect, Layer } from "effect";

import { AccountsDatabase, SessionSecret } from "./src/server/Accounts.ts";
import PracticeWorker from "./src/server/PracticeWorker.ts";
import ApiWorker from "./src/server/Worker.ts";

/** Everything the app runs on. `pnpm dev` starts it on this computer. */
export default Alchemy.Stack(
  "VampireSurvivorsGuide",
  {
    providers: Layer.mergeAll(
      Cloudflare.providers(),
      // Each player's Durable Object, which the Workers below host.
      DomainCloudflare.providers()
    ),
    state: Alchemy.localState(),
  },
  Effect.gen(function* () {
    const dev = yield* Alchemy.ALCHEMY_DEV;
    const stage = yield* Alchemy.Stage;
    const port = yield* Config.Port("WEB_PORT").pipe(Config.withDefault(8788));

    // Both Workers use these two by name.
    yield* AccountsDatabase;
    yield* SessionSecret;

    // Practice signs anyone in as the same player, so it is never deployed.
    const api = yield* dev && stage === "practice" ? PracticeWorker : ApiWorker;
    const web = yield* Cloudflare.Website.Vite("Web", {
      assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: ["/api/*"],
      },
      // Fixed, because APP_ORIGIN has to name it.
      dev: { port, strictPort: true },
      env: { API: api },
      main: "src/server/Gateway.ts",
    });

    return { url: web.url.as<string>() };
  })
);
