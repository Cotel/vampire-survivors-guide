import { Effect } from "effect";
import type { Atom } from "effect/reactivity";

import type { Progress } from "#contracts";
import { GuideApi } from "#domain";

import { accountAtom, startOverWhenSignedOut } from "./account.ts";
import { freshId, resend, runtime } from "./client.ts";

const identify = Effect.fnUntraced(function* (get: Atom.FnContext) {
  const maybeProfileId = yield* get.result(accountAtom);
  const profileId = yield* Effect.fromOption(maybeProfileId);
  const commandId = yield* freshId;

  return { commandId, profileId };
});

export const configureProfileAtom = runtime.fn<Progress.Setup>()(
  Effect.fnUntraced(function* (setup, get) {
    const client = yield* GuideApi.Client;
    const { commandId, profileId } = yield* identify(get);
    yield* client
      .ConfigureProfile({ profileId, setup }, { commandId })
      .pipe(resend, startOverWhenSignedOut);
  })
);

export const markEntriesAtom = runtime.fn<readonly Progress.ManualMark[]>()(
  Effect.fnUntraced(function* (marks, get) {
    const client = yield* GuideApi.Client;
    const { commandId, profileId } = yield* identify(get);
    yield* client
      .MarkEntries({ marks, profileId }, { commandId })
      .pipe(resend, startOverWhenSignedOut);
  }),
  { concurrent: true }
);

export const undoOperationAtom = runtime.fn<Progress.OperationId>()(
  Effect.fnUntraced(function* (operationId, get) {
    const client = yield* GuideApi.Client;
    const { commandId, profileId } = yield* identify(get);
    yield* client
      .UndoOperation({ operationId, profileId }, { commandId })
      .pipe(resend, startOverWhenSignedOut);
  })
);
