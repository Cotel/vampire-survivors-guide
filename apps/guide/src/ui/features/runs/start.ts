import { Effect } from "effect";

import { freshId, runtime, sessionAtom } from "#connection";
import { Ids } from "#contracts";
import type { Planner } from "#contracts";
import { Session } from "#state";

export const startRunAtom = runtime.fn<Planner.Run>()(
  Effect.fnUntraced(function* (run, get) {
    const id = yield* freshId;
    const runId = Ids.RunId.make(id);
    get.set(sessionAtom, Session.Message.StartedRun({ run, runId }));
  })
);
