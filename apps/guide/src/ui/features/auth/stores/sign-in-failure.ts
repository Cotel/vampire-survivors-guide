import { Option, Record } from "effect";
import { Atom } from "effect/reactivity";

const texts: Readonly<Record<string, string>> = {
  Rejected: "Steam couldn't confirm your sign-in. Please try again.",
  Unavailable:
    "Signing in isn't working right now. Please try again in a few minutes.",
};

/** The server comes back with `?signIn=...`. Read once, then out of the address. */
export const signInFailureAtom = Atom.keepAlive(
  Atom.make((): Option.Option<string> => {
    const reason = new URLSearchParams(window.location.search).get("signIn");

    if (reason === null) {
      return Option.none();
    }

    window.history.replaceState(null, "", window.location.pathname);

    // Whatever comes in the address: only our own keys count.
    return Record.get(texts, reason);
  })
);
