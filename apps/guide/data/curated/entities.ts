import { Array, pipe } from "effect";

import type { Catalog } from "#contracts";

import { SAVED_COUNTERPARTS } from "./saveIds.ts";

/** Facts about entities that the wiki only gives in prose. */

/** Unused content and relics that only exist inside adventures. */
export const EXCLUDED_PAGES: ReadonlySet<string> = new Set([
  "LATODISOTTO",
  "Tetraforce",
  "Aspect of Sun",
  "Aspect of Moon",
  "Aspect of City",
  "Aspect of Volcano",
  "Aspect of Seawinds",
  "Aspect of Stone",
  "Aspect of Black",
  "Aspect of Fate",
  "Aspect of Wrath",
  "Aspect of Sovereign",
  "Aspect of Implacability",
  "Aspect of Mirth",
]);

/** What a new profile that owns the pack can already use. */
export const INITIAL: ReadonlySet<Catalog.EntityId> = new Set([
  "character:antonio-belpaese",
  "weapon:whip",
  "weapon:magic-wand",
  "weapon:knife",
  "weapon:axe",
  "weapon:king-bible",
  "weapon:santa-water",
  "weapon:laurel",
  "passive:spinach",
  "passive:armor",
  // Appear by themselves once a weapon of their DLC is held.
  "passive:weapon-power-up",
  "passive:outer-saboteur",
  "passive:academy-badge",
  "passive:mini-crewmate",
  "passive:mini-engineer",
  "passive:mini-ghost",
  "passive:mini-shapeshifter",
  "passive:mini-guardian",
  "passive:mini-impostor",
  "passive:mini-scientist",
  "passive:mini-horse",
  "stage:mad-forest",
]);

const RINGS: readonly Catalog.EntityId[] = [
  "passive:silver-ring",
  "passive:gold-ring",
  "passive:metaglio-left",
  "passive:metaglio-right",
];

/** Rings and metaglios lie in "most stages"; only the normal ones are listed. */
export const STAGE_ITEMS: Readonly<
  Record<Catalog.EntityId, readonly Catalog.EntityId[]>
> = {
  "stage:cappella-magna": RINGS,
  "stage:dairy-plant": RINGS,
  "stage:gallo-tower": RINGS,
  "stage:inlaid-library": RINGS,
  "stage:mad-forest": RINGS,
};

/** Characters whose infobox lists a weapon they do not really start with. */
export const STARTING_WEAPONS: Readonly<
  Record<Catalog.EntityId, readonly Catalog.EntityId[]>
> = {
  "character:nameless-saint": [],
};

/** The five stages whose hyper mode unlocks the bonus and challenge stages. */
export const NORMAL_STAGES = [
  "mad-forest",
  "inlaid-library",
  "dairy-plant",
  "gallo-tower",
  "cappella-magna",
] as const;

const feature = (
  id: string,
  name: string,
  pack: Catalog.PackId = "base"
): Catalog.Entity => ({
  id: `feature:${id}`,
  initial: false,
  kind: "feature",
  name,
  pack,
  sources: ["wiki:Achievements"],
});

const counterpart = (
  id: string,
  name: string,
  pack: Catalog.PackId = "base"
): Catalog.Entity => {
  const gameId = SAVED_COUNTERPARTS[`weapon:${id}`];

  return {
    ...(gameId !== undefined && { gameId }),
    id: `weapon:${id}`,
    initial: false,
    kind: "weapon",
    name,
    pack,
    sources: ["wiki:Gemini (I)"],
  };
};

export const EXTRA_ENTITIES: readonly Catalog.Entity[] = [
  feature("hyper-mad-forest", "Hyper Mad Forest"),
  feature("hyper-inlaid-library", "Hyper Inlaid Library"),
  feature("hyper-dairy-plant", "Hyper Dairy Plant"),
  feature("hyper-gallo-tower", "Hyper Gallo Tower"),
  feature("hyper-cappella-magna", "Hyper Cappella Magna"),
  feature("dlc-hyper-mt-moonspell", "Hyper Mt.Moonspell", "moonspell"),
  feature("dlc-hyper-lake-foscari", "Hyper Lake Foscari", "foscari"),
  feature("dlc-hyper-abyss-foscari", "Hyper Abyss Foscari", "foscari"),
  feature(
    "dlc-hyper-polus-replica",
    "Hyper Polus Replica",
    "emergency-meeting"
  ),
  feature("dlc-hyper-neo-galuga", "Hyper Neo Galuga", "operation-guns"),
  feature(
    "dlc-hyper-ode-to-castlevania",
    "Hyper Ode to Castlevania",
    "castlevania"
  ),
  feature(
    "dlc-hyper-emerald-diorama",
    "Hyper Emerald Diorama",
    "emerald-diorama"
  ),
  feature("dlc-hyper-ante-chamber", "Hyper Ante Chamber", "ante-chamber"),
  feature("dlc-hyper-red-moon-manor", "Hyper Red Moon Manor", "bloodmoon"),
  counterpart("cygnus", "Cygnus"),
  counterpart("zhar-ptytsia", "Zhar Ptytsia"),
  counterpart("red-muscle", "Red Muscle"),
  counterpart("twice-upon-a-time", "Twice Upon a Time"),
  counterpart("flock-destroyer", "Flock Destroyer"),
  counterpart("horse-cartridge", "Horse Cartridge"),
  counterpart("levelineh", "Levelin'Eh"),
  counterpart("silver-sliver", "Silver Sliver", "foscari"),
  counterpart("party-pooper", "Party Pooper", "foscari"),
  counterpart("silver-tongue", "Silver Tongue", "emergency-meeting"),
  counterpart("prism-damsel", "Prism Damsel", "operation-guns"),
  ...pipe(
    [
      "Globus",
      "Raging Fire",
      "Ice Fang",
      "Rock Riot",
      "Gale Force",
      "Fulgur",
      "Keremet Bubbles",
      "Refectio",
      "Hex",
      "Anura",
    ] as const,
    Array.map((name) =>
      counterpart(
        `speculo-${name.toLowerCase().replaceAll(" ", "-")}`,
        `Speculo ${name}`,
        "castlevania"
      )
    )
  ),
];

/** Names used in achievements for entities called otherwise in the wiki. */
export const ALIASES: Readonly<Record<string, Catalog.EntityId>> = {
  Clerici: "character:suor-clerici",
  "Dmitri Blinov": "character:dmitrii-blinov",
  "Grant Dynasty": "character:grant-danasty",
  Joachim: "character:joachim-armster",
  Nathan: "character:nathan-graves",
  "Stanley Ironside": "character:stanley",
  Walter: "character:walter-bernhard",
  "Guardian Targe": "weapon:guardians-targe",
  Dolores: "character:dolores",
  Krochi: "character:krochi-freetto",
  Magnet: "passive:attractorb",
  Molise: "stage:il-molise",
  "Pearl Magatama": "passive:pearl-magatama",
  Tiragisú: "passive:tirajisu",
};
