import * as Cloudflare from "@alchemy.run/cloudflare";
import { Config, Effect } from "effect";

/** The pages, at the only address players open: it hands `/api` to the Api. */
export const Web = Effect.fnUntraced(function* ({
  api,
}: {
  readonly api: Cloudflare.Worker;
}) {
  const port = yield* Config.Port("WEB_PORT").pipe(Config.withDefault(8788));

  return yield* Cloudflare.Website.Vite("Web", {
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    // Fixed, because APP_ORIGIN has to name it.
    dev: { port, strictPort: true },
    env: { API: api },
    main: "src/server/Gateway.ts",
  });
});
