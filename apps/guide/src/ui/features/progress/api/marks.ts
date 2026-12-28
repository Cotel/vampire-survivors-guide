import { Effect } from "effect";
import { Atom } from "effect/reactivity";

import { GuideApi } from "#api";
import type { Progress } from "#contracts";
import { resend, runtime } from "#ui/lib/client.ts";
import { startOverWhenSignedOut } from "#ui/stores/account.ts";
import { identify } from "#ui/stores/identify.ts";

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
