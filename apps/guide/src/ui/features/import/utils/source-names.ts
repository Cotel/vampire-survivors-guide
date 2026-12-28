import type { Progress } from "#api";

export const sourceNames: Readonly<Record<Progress.ImportSource, string>> = {
  save: "your save file",
  steam: "Steam",
};
