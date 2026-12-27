import * as Cloudflare from "@alchemy.run/cloudflare";
import * as DomainCloudflare from "@alchemy.run/domain/Cloudflare";
import * as Alchemy from "alchemy";
import { Config, Effect, Layer } from "effect";

export const settings = {
  providers: Layer.mergeAll(
    Cloudflare.providers(),
    DomainCloudflare.providers()
  ),
  state: Alchemy.localState(),
};

/** The web, which hands `/api` to that Worker. */
export const webFor = Effect.fn("Stack.webFor")(function* (
  api: Cloudflare.Worker
) {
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
});
