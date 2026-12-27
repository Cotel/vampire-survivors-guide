import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import { GuideApi } from "#api";
import { identify, resend, runtime, startOverWhenSignedOut } from "#connection";
import type { Progress } from "#contracts";

export const markEntriesAtom = Atom.keepAlive(
  runtime.fn<readonly Progress.ManualMark[]>()(
    Effect.fnUntraced(function* (marks, get) {
      const client = yield* GuideApi.Client;
      const { commandId, profileId } = yield* identify(get);
      yield* client
        .MarkEntries({ marks, profileId }, { commandId })
        .pipe(resend, startOverWhenSignedOut);
    }),
    { concurrent: true }
  )
);

export const undoOperationAtom = Atom.keepAlive(
  runtime.fn<Progress.OperationId>()(
    Effect.fnUntraced(function* (operationId, get) {
      const client = yield* GuideApi.Client;
      const { commandId, profileId } = yield* identify(get);
      yield* client
        .UndoOperation({ operationId, profileId }, { commandId })
        .pipe(resend, startOverWhenSignedOut);
    }),
    { concurrent: true }
  )
);
