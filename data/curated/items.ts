import type { Catalog } from "#contracts";

/** Where to get items that are neither unlocked first nor a starting weapon. */
export interface ItemRoute {
  readonly characters?: readonly Catalog.EntityId[];
  readonly arcanas?: readonly Catalog.EntityId[];
  readonly gaps?: readonly string[];
  /** Another weapon that brings this one along. */
  readonly holding?: Catalog.EntityId;
  readonly needs?: readonly Catalog.EntityId[];
  readonly stages?: readonly Catalog.EntityId[];
  readonly steps: readonly string[];
}

/** Characters that fly and can hurt: Ghost Lino flies too, but deals no damage. */
export const FLIERS: readonly Catalog.EntityId[] = [
  "character:gyoruntin",
  "character:chaos",
  "character:stone-skull",
  "character:guardian-pina",
  "character:megalo-sargon",
  "character:baalthamut",
  "character:alamaric-sniper",
  "character:carmilla",
  "character:ferryman",
  "character:malphas",
  "character:ruler-sword",
];

const gemini = (base: Catalog.EntityId, name: string): ItemRoute => ({
  arcanas: ["arcana:gemini"],
  holding: base,
  steps: [
    `With the Gemini arcana active, ${name} appears next to its counterpart.`,
  ],
});

const exotic = (name: string): ItemRoute => ({
  holding: "passive:amimic",
  steps: [
    `Level the Amimic up to level 3: from then on, ${name} can show up when you level up.`,
  ],
});

const overhealing = (name: string): ItemRoute => ({
  characters: ["character:spiritoso"],
  steps: [`Heal 64 points above your Max Health to receive ${name}.`],
});

const tuna = (name: string, evolutions: number): ItemRoute => ({
  holding: "weapon:penshin-fatcha",
  steps: [
    `Evolve Penshin Fatcha and always choose the new form: number ${evolutions + 1} is ${name}. Each form evolves at level 6, with no passive item. Unlocked forms carry over between runs.`,
  ],
});

/** Spells that a castle boss drops, so nobody has to start with them. */
const bossSpell = (step: string, gate?: Catalog.EntityId): ItemRoute => ({
  ...(gate !== undefined && { needs: [gate] }),
  stages: ["stage:ode-to-castlevania"],
  steps: [step],
});

export const ITEM_ROUTES: Readonly<Record<Catalog.EntityId, ItemRoute>> = {
  "weapon:arma-dio": {
    stages: ["stage:laborratory"],
    steps: [
      "Go north through the rooms and hit the levers until an Arma Dio appears. Pick it up.",
    ],
  },
  "weapon:gale-force": bossSpell(
    "Defeat Zephyr in the center of the Clock Tower: it drops Gale Force.",
    "relic:capra-gate"
  ),
  "weapon:hex": bossSpell(
    "Defeat the Mummy near the east exit of the Maze: it drops Hex.",
    "relic:serpent-gate"
  ),
  "weapon:ice-fang": bossSpell(
    "Defeat Brachyura in the stairway area: it drops Ice Fang."
  ),
  "weapon:keremet-bubbles": bossSpell(
    "In the northwest of the castle, activate Keremet's rune and defeat it: it drops Keremet Bubbles."
  ),
  "weapon:refectio": bossSpell(
    "Defeat Jiang Shi at the top of the Cathedral, next to the Clock Tower: it drops Refectio.",
    "relic:beast-gate"
  ),
  "weapon:rock-riot": bossSpell(
    "Defeat Behemoth north of the starting area: it drops Rock Riot."
  ),
  "passive:amimic": {
    stages: ["stage:biggus-discus"],
    steps: ["Defeat Chest'Ello so that it drops the Amimic, then pick it up."],
  },
  "passive:amimic-apollo": exotic("Amimic Apollo"),
  "passive:amimic-hephaestus": exotic("Amimic Hephaestus"),
  "passive:amimic-omega": exotic("Amimic Omega"),
  "passive:amimic-valkyrie": exotic("Amimic Valkyrie"),
  "weapon:chaos-rune": {
    needs: ["relic:forbidden-scrolls-of-morbane"],
    steps: [
      'Before you start, cast the spell "guinigigi" in the Forbidden Scrolls: it unlocks Chaos Rune.',
    ],
  },
  "weapon:descent-into-misery": {
    stages: ["stage:red-moon-manor"],
    steps: ["Pick up Descent Into Misery from the floor of the map."],
  },
  "weapon:emerald-rapture": {
    characters: FLIERS,
    stages: ["stage:emerald-diorama"],
    steps: [
      "Fly to the Psychic Ogre, the boss of The Junction, and defeat it: it drops this weapon.",
    ],
  },
  "weapon:lifesign-scan": {
    stages: ["stage:polus-replica"],
    steps: ["Pick up the Lifesign Scan from the floor of the map."],
  },
  "weapon:lunarbight": overhealing("the LunarBight"),
  "weapon:lunarsight": overhealing("the LunarSight"),
  "weapon:cygnus": gemini("weapon:peachone", "Cygnus"),
  "weapon:flock-destroyer": gemini("weapon:gatti-amari", "Flock Destroyer"),
  "weapon:horse-cartridge": gemini("weapon:ammo-appalate", "Horse Cartridge"),
  "weapon:levelineh": gemini("weapon:santa-javelin", "Levelin'Eh"),
  "weapon:party-pooper": gemini("weapon:party-popper", "Party Pooper"),
  "weapon:prism-damsel": gemini("weapon:prism-lass", "Prism Damsel"),
  "weapon:red-muscle": gemini("weapon:phiera-der-tuphello", "Red Muscle"),
  "weapon:silver-sliver": gemini("weapon:shadow-servant", "Silver Sliver"),
  "weapon:silver-tongue": gemini("weapon:sharp-tongue", "Silver Tongue"),
  "weapon:speculo-anura": gemini("weapon:anura", "Speculo Anura"),
  "weapon:speculo-fulgur": gemini("weapon:fulgur", "Speculo Fulgur"),
  "weapon:speculo-gale-force": gemini(
    "weapon:gale-force",
    "Speculo Gale Force"
  ),
  "weapon:speculo-globus": gemini("weapon:globus", "Speculo Globus"),
  "weapon:speculo-hex": gemini("weapon:hex", "Speculo Hex"),
  "weapon:speculo-ice-fang": gemini("weapon:ice-fang", "Speculo Ice Fang"),
  "weapon:speculo-keremet-bubbles": gemini(
    "weapon:keremet-bubbles",
    "Speculo Keremet Bubbles"
  ),
  "weapon:speculo-raging-fire": gemini(
    "weapon:raging-fire",
    "Speculo Raging Fire"
  ),
  "weapon:speculo-refectio": gemini("weapon:refectio", "Speculo Refectio"),
  "weapon:speculo-rock-riot": gemini("weapon:rock-riot", "Speculo Rock Riot"),
  "weapon:penshin-fatcha": {
    stages: ["stage:the-lycaeum"],
    steps: ["Pick up Penshin Fatcha from the floor of the map."],
  },
  "weapon:tonnado": tuna("Tonnado", 1),
  "weapon:tonne": tuna("Tonne", 4),
  "weapon:tonno-subito": tuna("Tonno Subito", 0),
  "weapon:tonnoddeeo": tuna("Tonn'oddeeo", 3),
  "weapon:tonnomoto": tuna("Tonn'omoto", 2),
  "weapon:unsurpassed": tuna("Unsurpassed", 5),
  "weapon:twice-upon-a-time": gemini(
    "weapon:eight-the-sparrow",
    "Twice Upon a Time"
  ),
  "weapon:zhar-ptytsia": gemini("weapon:ebony-wings", "Zhar Ptytsia"),
};
