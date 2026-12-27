import * as Alchemy from "alchemy";
import { Effect } from "effect";

import { settings, webFor } from "../../src/server/stack.ts";
import SimulatedSteamWorker from "./SimulatedSteamWorker.ts";

/** For the tests on this computer. Never deploy it: anyone gets in as anyone. */
export default Alchemy.Stack(
  "VampireSurvivorsGuideTests",
  settings,
  Effect.gen(function* () {
    const dev = yield* Alchemy.ALCHEMY_DEV;

    if (!dev) {
      return yield* Effect.die(new Error("Only for alchemy dev"));
    }

    const api = yield* SimulatedSteamWorker;

    return yield* webFor(api);
  })
);
