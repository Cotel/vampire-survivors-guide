import { useAtomValue } from "@effect/atom-react";
import { Option } from "effect";

import { signInFailureAtom } from "../stores/sign-in-failure.ts";

export const SignIn = () => {
  const failure = Option.getOrNull(useAtomValue(signInFailureAtom));

  return (
    <main className="welcome">
      <section className="panel slate sheet">
        <h1>Vampire Survivors Guide</h1>
        <p>
          Which run to play next, with which character, stage and weapons, to
          reach 100%.
        </p>
        {failure !== null && <p role="alert">{failure}</p>}
        <a className="button green big" href="/api/auth/steam">
          Sign in with Steam
        </a>
        <p className="hint">
          Your progress is private. Fan-made guide, not affiliated with poncle.
        </p>
      </section>
    </main>
  );
};
