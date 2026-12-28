export interface Tagged {
  readonly _tag: string;
}

const texts: Readonly<Record<string, string>> = {
  FileUnreadable:
    "We couldn't open the file. The game may have changed it: choose it again.",
  GuideChanged:
    "This run changed on another device. Reload the page to see it.",
  NoFile: "Choose your save file.",
  NotASave: "This file is not a Vampire Survivors save.",
  RunAlreadyFinished: "This run is already closed, maybe from another device.",
  RunInProgress:
    "Another run is already in progress. Finish or discard it before starting a new one.",
  RunNotActive: "This run is already closed, maybe from another device.",
  OperationNotFound: "This change is too old to undo.",
  SaveUnreadable:
    "We couldn't read the file. Check that it is a copy of your save.",
  SteamProfilePrivate:
    "Your Steam profile hides your achievements. In Steam's privacy settings, set “My profile” and “Game details” to public and try again.",
  SteamUnavailable:
    "Steam isn't responding right now. Your saved progress hasn't changed.",
};

const connection = "We couldn't connect. Check your connection and try again.";

export const planning = "We couldn't work out your next run. Try again.";

/** After the reason, when the run goes back to what the server has. */
export const unsaved = "Your last changes to it weren't saved.";

/** What to tell the player. Whatever has no text of its own is a lost connection. */
export const textOf = ({ _tag }: Tagged): string => texts[_tag] ?? connection;
