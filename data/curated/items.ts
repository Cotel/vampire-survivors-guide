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
  steps: [`Con el arcano Géminis activo, ${name} aparece junto a su pareja.`],
});

const exotic = (name: string): ItemRoute => ({
  holding: "passive:amimic",
  steps: [
    `Sube el Amimic al nivel 3: desde entonces ${name} puede salir al subir de nivel.`,
  ],
});

const overhealing = (name: string): ItemRoute => ({
  characters: ["character:spiritoso"],
  steps: [
    `Cúrate 64 puntos por encima de tu salud máxima para recibir ${name}.`,
  ],
});

const tuna = (name: string, evolutions: number): ItemRoute => ({
  holding: "weapon:penshin-fatcha",
  steps: [
    `Evoluciona Penshin Fatcha y elige siempre la forma nueva: la número ${evolutions + 1} es ${name}. Cada forma evoluciona al nivel 6, sin pasivo. Las formas ya abiertas se conservan entre partidas.`,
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
      "Avanza hacia el norte por las salas y golpea las palancas hasta que aparezca un Arma Dio. Recógelo.",
    ],
  },
  "weapon:gale-force": bossSpell(
    "Derrota a Zephyr en el centro de la Torre del Reloj: suelta Gale Force.",
    "relic:capra-gate"
  ),
  "weapon:hex": bossSpell(
    "Derrota a la Momia cerca de la salida este del Laberinto: suelta Hex.",
    "relic:serpent-gate"
  ),
  "weapon:ice-fang": bossSpell(
    "Derrota a Brachyura en la zona de la escalera: suelta Ice Fang."
  ),
  "weapon:keremet-bubbles": bossSpell(
    "En el noroeste del castillo, activa la runa de Keremet y derrótalo: suelta Keremet Bubbles."
  ),
  "weapon:refectio": bossSpell(
    "Derrota a Jiang Shi en lo alto de la Catedral, junto a la Torre del Reloj: suelta Refectio.",
    "relic:beast-gate"
  ),
  "weapon:rock-riot": bossSpell(
    "Derrota a Behemoth al norte de la zona inicial: suelta Rock Riot."
  ),
  "passive:amimic": {
    stages: ["stage:biggus-discus"],
    steps: ["Derrota a Chest'Ello para que suelte el Amimic y recógelo."],
  },
  "passive:amimic-apollo": exotic("Amimic Apollo"),
  "passive:amimic-hephaestus": exotic("Amimic Hephaestus"),
  "passive:amimic-omega": exotic("Amimic Omega"),
  "passive:amimic-valkyrie": exotic("Amimic Valkyrie"),
  "weapon:chaos-rune": {
    needs: ["relic:forbidden-scrolls-of-morbane"],
    steps: [
      "Antes de empezar, lanza el hechizo «guinigigi» en los Pergaminos prohibidos: desbloquea Chaos Rune.",
    ],
  },
  "weapon:descent-into-misery": {
    stages: ["stage:red-moon-manor"],
    steps: ["Recoge Descent Into Misery del suelo del mapa."],
  },
  "weapon:emerald-rapture": {
    characters: FLIERS,
    stages: ["stage:emerald-diorama"],
    steps: [
      "Vuela hasta el Psychic Ogre, el jefe de The Junction, y derrótalo: suelta esta arma.",
    ],
  },
  "weapon:lifesign-scan": {
    stages: ["stage:polus-replica"],
    steps: ["Recoge el Escáner médico del suelo del mapa."],
  },
  "weapon:lunarbight": overhealing("la Bahía lunar"),
  "weapon:lunarsight": overhealing("la Visión lunar"),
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
    steps: ["Recoge Penshin Fatcha del suelo del mapa."],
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
