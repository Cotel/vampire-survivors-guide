import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import * as Effect from "effect/Effect";

// The Api Worker joins this stack when feat/progress is integrated.
export default Alchemy.Stack(
  "VampireSurvivorsGuide",
  { providers: Cloudflare.providers(), state: Alchemy.localState() },
  Effect.gen(function* () {
    const web = yield* Cloudflare.Website.Vite("Web", {
      assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: ["/api/*"],
      },
    });

    return { url: web.url.as<string>() };
  })
);
