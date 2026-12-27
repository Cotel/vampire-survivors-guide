import type { Catalog } from "#contracts";

/** Where to meet the enemies that achievements ask to defeat in bulk. */
export const HAUNTS: Readonly<
  Record<
    string,
    { readonly stages: readonly Catalog.EntityId[]; readonly step: string }
  >
> = {
  "Dragon Shrimps": {
    stages: ["stage:gallo-tower", "stage:boss-rash", "stage:the-bone-zone"],
    step: "Dragon Shrimps appear for almost the whole run in Gallo Tower, and between minutes 12 and 19 in The Bone Zone. Bosses do not count.",
  },
  "Jaman Jatos": {
    stages: ["stage:red-moon-manor"],
    step: "Stay in the gap of the northeast maze, above the northernmost Pummarola: Jaman Jatos appear there.",
  },
  Kappa: {
    stages: ["stage:mt-moonspell"],
    step: "Kappa appear in this stage.",
  },
  "Lion Heads": {
    stages: ["stage:inlaid-library"],
    step: "In the Inlaid Library, Lion Heads appear at minutes 10, 11, 18, 20 to 23 and 29.",
  },
  "Milk Elementals": {
    stages: ["stage:dairy-plant", "stage:boss-rash", "stage:mazerella"],
    step: "In the Dairy Plant, Milk Elementals appear at minutes 1 to 6, 9 and 10.",
  },
  "Rotting Ghouls": {
    stages: ["stage:abyss-foscari"],
    step: "Rotting Ghouls appear at minutes 0, 1, 5, 6, 9, 10, 13 and 23.",
  },
  Sammies: {
    stages: ["stage:lake-foscari"],
    step: "Sammies appear at minutes 0, 6 and 7.",
  },
  Skeletons: {
    stages: ["stage:mad-forest", "stage:dairy-plant", "stage:the-bone-zone"],
    step: "Skeletons appear almost every minute in The Bone Zone; in Mad Forest, at minutes 3, 4, 11 and 12.",
  },
  "Stage Killers": {
    stages: ["stage:cappella-magna"],
    step: "Stage Killers appear at minutes 21 and 26.",
  },
  "suspicious looking enemies": {
    stages: ["stage:polus-replica"],
    step: "Suspicious looking enemies appear at minutes 4, 12, 13 and 25.",
  },
};
