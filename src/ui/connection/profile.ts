import { Effect, Option, Schema } from "effect";
import { Atom } from "effect/reactivity";

import { Progress } from "#contracts";
import { GuideApi } from "#domain";

import { accountAtom, startOverWhenSignedOut } from "./account.ts";
import { freshId, resend, runtime } from "./client.ts";

const identify = Effect.fnUntraced(function* (get: Atom.FnContext) {
  const maybeProfileId = yield* get.result(accountAtom);
  const profileId = yield* Effect.fromOption(maybeProfileId);
  const commandId = yield* freshId;

  return { commandId, profileId };
});

interface SentSetup {
  readonly commandId: string;
  readonly setup: Progress.Setup;
}

/** What the player chose, until the server has it: a failure must not lose it. */
export const sentSetupAtom = Atom.keepAlive(
  Atom.make(Option.none<SentSetup>())
);

const isSameSetup = Schema.toEquivalence(Progress.Setup);

// Kept alive: leaving the screen that sent one of these must not cancel it.

export const configureProfileAtom = Atom.keepAlive(
  runtime.fn<Progress.Setup>()(
    Effect.fnUntraced(function* (setup, get) {
      const { registry } = get;
      const client = yield* GuideApi.Client;
      const { commandId: nextId, profileId } = yield* identify(get);
      // The lost answer may have been a yes: the same id cannot save it twice.
      const commandId = Option.match(
        Option.filter(registry.get(sentSetupAtom), (sent) =>
          isSameSetup(sent.setup, setup)
        ),
        { onNone: () => nextId, onSome: (sent) => sent.commandId }
      );
      registry.set(sentSetupAtom, Option.some({ commandId, setup }));
      yield* client
        .ConfigureProfile({ profileId, setup }, { commandId })
        .pipe(resend, startOverWhenSignedOut);
      registry.set(sentSetupAtom, Option.none());
    })
  )
);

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
