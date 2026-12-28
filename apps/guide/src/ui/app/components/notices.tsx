import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Option } from "effect";

import { connectionAtom } from "#ui/stores/live-progress.ts";
import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";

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
  const { maybeAnswering, maybeEnding, maybeLocalGuide } =
    useAtomValue(sessionAtom);
  const connection = useAtomValue(connectionAtom);
  const isSaving =
    Option.isSome(maybeAnswering) ||
    Option.isSome(maybeEnding) ||
    Option.exists(maybeLocalGuide, ({ savesInFlight }) => savesInFlight > 0);

  if (connection === "Lost") {
    return (
      <output className="status">
        No connection. Your progress will catch up when it is back.
      </output>
    );
  }

  return isSaving && <output className="status">Saving…</output>;
};
