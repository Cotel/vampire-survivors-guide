import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import { useState } from "react";

import { timeOf } from "#ui/utils/time-of.ts";

import { closeSessionAtom, openSessionsAtom } from "../api/sessions.ts";

/** Where the player is signed in, to close a device they no longer use. */
export const OpenSessions = () => {
  const reading = useAtomValue(openSessionsAtom);
  const readAgain = useAtomRefresh(openSessionsAtom);
  const close = useAtomSet(closeSessionAtom);
  const closing = useAtomValue(closeSessionAtom);
  const [sentId, setSentId] = useState("");
  const isClosing = closing.waiting || (reading.waiting && sentId !== "");
  const hasFailed = AsyncResult.isFailure(closing) && !closing.waiting;
  const sessions = Option.getOrElse(AsyncResult.value(reading), () => []);

  return (
    <section aria-label="Open sessions" className="panel slate">
      <h2>Open sessions</h2>
      <p>
        The devices where you are signed in. Close any you don&apos;t recognize.
      </p>
      {hasFailed && sentId !== "" && (
        <p role="alert">We couldn&apos;t close it. Try again.</p>
      )}
      {AsyncResult.isFailure(reading) && (
        <>
          <p role="alert">We couldn&apos;t load your open sessions.</p>
          <button
            className="button blue compact"
            disabled={reading.waiting}
            onClick={readAgain}
            type="button"
          >
            Try again
          </button>
        </>
      )}
      <ul className="history">
        {Array.map(sessions, ({ device, id, isCurrent, openedAt }) => (
          <li key={id}>
            <span>
              <b>{device}</b>
              {isCurrent && ", this device"}
              <small>Signed in {timeOf(openedAt)}</small>
            </span>
            {!isCurrent && (
              <button
                aria-label={`Close ${device}`}
                className="button red compact"
                disabled={isClosing}
                onClick={() => {
                  setSentId(id);
                  close(id);
                }}
                type="button"
              >
                {isClosing && sentId === id ? "Closing…" : "Close"}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
