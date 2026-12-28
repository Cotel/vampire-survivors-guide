import { Effect } from "effect";

import { Ids } from "#contracts";
import type { Planner } from "#contracts";
import { freshId, runtime } from "#ui/lib/client.ts";
import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";

export const startRunAtom = runtime.fn<Planner.Run>()(
  Effect.fnUntraced(function* (run, get) {
    const id = yield* freshId;
    const runId = Ids.RunId.make(id);
    get.set(sessionAtom, Session.Message.StartedRun({ run, runId }));
  })
);
