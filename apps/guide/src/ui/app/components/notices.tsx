import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Option } from "effect";

import { connectionAtom } from "#ui/stores/live-progress.ts";
import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";

import { isUnsavedAtom } from "../stores/unsaved.ts";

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
  const isUnsaved = useAtomValue(isUnsavedAtom);
  const connection = useAtomValue(connectionAtom);

  if (isUnsaved) {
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

/** In sight wherever the player is in the page, until the server has it all. */
export const UnsavedNotice = () =>
  useAtomValue(isUnsavedAtom) && (
    <output className="status stuck">
      Not saved yet. Keep this page open until the connection is back.
    </output>
  );
