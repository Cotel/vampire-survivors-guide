import * as Cloudflare from "@alchemy.run/cloudflare";
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare";
import * as Alchemy from "alchemy";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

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
    const api = yield* ApiWorker;
    const web = yield* Cloudflare.Website.Vite("Web", {
      assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: ["/api/*"],
      },
      // Fixed, because APP_ORIGIN has to name it.
      dev: { port: 8788, strictPort: true },
      env: { API: api },
      main: "src/server/Gateway.ts",
      // Tells vite.config.ts to leave /api to the Worker.
      mode: "cloudflare",
    });

    return { url: web.url.as<string>() };
  })
);
