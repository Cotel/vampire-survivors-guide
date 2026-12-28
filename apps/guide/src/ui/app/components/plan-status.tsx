import { useAtomSet, useAtomValue } from "@effect/atom-react";

import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";

export const PlanStatus = () => {
  const { planning } = useAtomValue(sessionAtom);
  const send = useAtomSet(sessionAtom);

  if (Session.Planning.$is("Calculating")(planning)) {
    return <output className="status">Working out your next run…</output>;
  }

  return (
    Session.Planning.$is("Failed")(planning) && (
      <div className="panel red notice" role="alert">
        <p>{planning.reason}</p>
        <button
          className="button blue"
          onClick={() => {
            send(Session.Message.RequestedPlanAgain());
          }}
          type="button"
        >
          Try again
        </button>
      </div>
    )
  );
};
