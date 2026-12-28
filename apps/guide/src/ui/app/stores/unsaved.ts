import { Atom } from "effect/reactivity";

import { connectionAtom } from "#ui/stores/live-progress.ts";
import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";

const isSavingAtom = Atom.make((get) => Session.isSaving(get(sessionAtom)));

/** What the player did is only here, and saving it is not a matter of a moment. */
export const isUnsavedAtom = Atom.make(
  (get) =>
    get(isSavingAtom) &&
    (get(sessionAtom).isUnanswered || get(connectionAtom) === "Lost")
);

const askBeforeLeaving = (event: BeforeUnloadEvent) => {
  event.preventDefault();
};

/** Mounted, the browser asks before closing or reloading with something unsaved. */
export const leavingAtom = Atom.make((get) => {
  if (!get(isSavingAtom)) {
    return;
  }

  window.addEventListener("beforeunload", askBeforeLeaving);
  get.addFinalizer(() => {
    window.removeEventListener("beforeunload", askBeforeLeaving);
  });
});
