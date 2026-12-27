import * as Alchemy from "alchemy";
import * as Effect from "effect/Effect";

import PracticeWorker from "./src/server/PracticeWorker.ts";
import { settings, webFor } from "./src/server/stack.ts";
import ApiWorker from "./src/server/Worker.ts";

export default Alchemy.Stack(
  "VampireSurvivorsGuide",
  settings,
  Effect.gen(function* () {
    const dev = yield* Alchemy.ALCHEMY_DEV;
    const stage = yield* Alchemy.Stage;
    const api = yield* dev && stage === "practice" ? PracticeWorker : ApiWorker;

    return yield* webFor(api);
  })
);
