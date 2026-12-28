import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Option } from "effect";

import type { Delay } from "#ui/lib/client.ts";
import { connectionAtom } from "#ui/stores/live-progress.ts";
import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";

import { unsavedAtom } from "../stores/unsaved.ts";

/** What went wrong with the last action, until the player closes it. */
export const FailureNotice = () => {
  const { maybeFailure } = useAtomValue(sessionAtom);
  const send = useAtomSet(sessionAtom);

  return (
    Option.isSome(maybeFailure) && (
      <div className="panel red notice" role="alert">
        <p>{maybeFailure.value}</p>
        <button
          className="button blue"
          onClick={() => {
            send(Session.Message.DismissedFailure());
          }}
          type="button"
        >
          OK
        </button>
      </div>
    )
  );
};

/** One place to see whether what was just tapped is safe already. */
export const SavingNotice = () => {
  const session = useAtomValue(sessionAtom);
  const maybeDelay = useAtomValue(unsavedAtom);
  const connection = useAtomValue(connectionAtom);

  if (Option.isSome(maybeDelay)) {
    return null;
  }

  if (connection === "Lost") {
    return (
      <output className="status">
        No connection. Your progress will catch up when it is back.
      </output>
    );
  }

  return (
    Session.isSaving(session) && <output className="status">Saving…</output>
  );
};

const delays: Readonly<Record<Delay, string>> = {
  Failing:
    "Our server is having problems. We're still trying to save what you did: keep this page open.",
  Unanswered: "Still saving. Keep this page open until the connection is back.",
};

/** In sight wherever the player is in the page, until the server has it all. */
export const UnsavedNotice = () => {
  const maybeDelay = useAtomValue(unsavedAtom);

  return (
    Option.isSome(maybeDelay) && (
      <output className="status stuck">{delays[maybeDelay.value]}</output>
    )
  );
};
