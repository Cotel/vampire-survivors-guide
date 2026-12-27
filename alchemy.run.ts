import * as Cloudflare from "@alchemy.run/cloudflare";
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare";
import * as Alchemy from "alchemy";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import PracticeWorker from "./src/server/PracticeWorker.ts";
import ApiWorker from "./src/server/Worker.ts";

export default Alchemy.Stack(
  "VampireSurvivorsGuide",
  {
    providers: Layer.mergeAll(
      Cloudflare.providers(),
      DomainCloudflare.providers()
    ),
    state: Alchemy.localState(),
  },
  Effect.gen(function* () {
    const dev = yield* Alchemy.ALCHEMY_DEV;
    const stage = yield* Alchemy.Stage;
    const api = yield* dev && stage === "practice" ? PracticeWorker : ApiWorker;
    const port = yield* Config.Port("WEB_PORT").pipe(Config.withDefault(8788));
    const web = yield* Cloudflare.Website.Vite("Web", {
      assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: ["/api/*"],
      },
      // Fixed, because APP_ORIGIN has to name it.
      dev: { port, strictPort: true },
      env: { API: api },
      main: "src/server/Gateway.ts",
      // Tells vite.config.ts to leave /api to the Worker.
      mode: "cloudflare",
    });

    return { url: web.url.as<string>() };
  })
);
