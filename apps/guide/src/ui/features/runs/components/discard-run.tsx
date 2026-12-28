import { useAtomSet } from "@effect/atom-react";
import { useState } from "react";

import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";

export const DiscardRun = () => {
  const send = useAtomSet(sessionAtom);
  const [isAsking, setIsAsking] = useState(false);

  if (!isAsking) {
    return (
      <button
        className="button red"
        onClick={() => {
          setIsAsking(true);
        }}
        type="button"
      >
        Discard
      </button>
    );
  }

  return (
    <div className="panel grey">
      <p>Discard this run? Nothing you ticked in it will be saved.</p>
      <div className="buttons">
        <button
          className="button red compact"
          onClick={() => {
            send(Session.Message.DiscardedRun());
          }}
          type="button"
        >
          Discard it
        </button>
        <button
          className="button blue compact"
          onClick={() => {
            setIsAsking(false);
          }}
          type="button"
        >
          Keep playing
        </button>
      </div>
    </div>
  );
};
