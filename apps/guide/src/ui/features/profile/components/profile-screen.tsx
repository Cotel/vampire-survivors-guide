import { useAtomSet } from "@effect/atom-react";

import { signOutAtom } from "#ui/stores/account.ts";

import { OpenSessions } from "./open-sessions.tsx";
import { Setup } from "./setup.tsx";
import type { SetupProps } from "./setup.tsx";

export const ProfileScreen = (props: SetupProps) => {
  const signOut = useAtomSet(signOutAtom);

  return (
    <div className="narrow">
      <Setup {...props} />
      {props.setup !== null && <OpenSessions />}
      <button
        className="button red"
        onClick={() => {
          signOut();
        }}
        type="button"
      >
        Sign out
      </button>
    </div>
  );
};
