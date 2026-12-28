import { Effect } from "effect";
import type { Atom } from "effect/reactivity";

import { freshId } from "#ui/lib/client.ts";

import { accountAtom } from "./account.ts";

export const identify = Effect.fnUntraced(function* (get: Atom.FnContext) {
  const maybeProfileId = yield* get.result(accountAtom);
  const profileId = yield* Effect.fromOption(maybeProfileId);
  const commandId = yield* freshId;

  return { commandId, profileId };
});
