import { Atom } from "effect/reactivity";

import { importAtom } from "#ui/features/import/stores/import-atom.ts";
import { Import } from "#ui/features/import/stores/import.ts";
import { configureProfileAtom } from "#ui/features/profile/api/configure.ts";
import {
  markEntriesAtom,
  undoOperationAtom,
} from "#ui/features/progress/api/marks.ts";
import { hasSessionEndedAtom } from "#ui/stores/account.ts";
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

/** Everything on its way to the server, also what gives up after a few attempts. */
const isSendingAtom = Atom.make(
  (get) =>
    get(isSavingAtom) ||
    get(configureProfileAtom).waiting ||
    get(markEntriesAtom).waiting ||
    get(undoOperationAtom).waiting ||
    Import.$is("Applying")(get(importAtom))
);

const askBeforeLeaving = (event: BeforeUnloadEvent) => {
  event.preventDefault();
};

/**
 * Mounted, the browser asks before closing or reloading with something unsaved.
 * Not when the session ends: staying would not save it, so the way out says it.
 */
export const leavingAtom = Atom.make((get) => {
  if (get(hasSessionEndedAtom)) {
    // Read once: what fails from here on must not change the address.
    window.location.assign(get.once(isSendingAtom) ? "/?signIn=Unsaved" : "/");

    return;
  }

  if (!get(isSavingAtom)) {
    return;
  }

  window.addEventListener("beforeunload", askBeforeLeaving);
  get.addFinalizer(() => {
    window.removeEventListener("beforeunload", askBeforeLeaving);
  });
});
