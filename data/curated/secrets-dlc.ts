import { Array, pipe } from "effect";

import type { Catalog } from "#contracts";

import type { Draft } from "../scripts/lib/Draft.ts";
import { usable } from "../scripts/lib/Draft.ts";
import { FLIERS } from "./items.ts";
import {
  automatic,
  BLACK_DISK,
  CASTLE,
  inStage,
  PILE_OF_SECRETS,
  spell,
} from "./kit.ts";

const SERPENT = usable("relic:serpent-gate");
const BEAST = usable("relic:beast-gate");
const STONES = usable("relic:ebony-and-crimson-stones");
const DIORAMA = "stage:emerald-diorama";

/** Castle secrets stay closed until the Pile of Secrets is found. */
const castle = (
  steps: readonly string[],
  run: Catalog.RunSpec = {},
  rest: Omit<Draft, "run" | "steps"> = {}
): Draft =>
  inStage(CASTLE, steps, run, {
    ...rest,
    needs: [PILE_OF_SECRETS, ...(rest.needs ?? [])],
  });

const elsewhere = (
  stage: Catalog.EntityId,
  steps: readonly string[],
  run: Catalog.RunSpec = {},
  rest: Omit<Draft, "run" | "steps"> = {}
): Draft =>
  inStage(stage, steps, run, {
    ...rest,
    needs: [PILE_OF_SECRETS, ...(rest.needs ?? [])],
  });

const megalo = (who: Catalog.EntityId): Draft =>
  castle(
    [
      "Derrota a 100.000 enemigos en esta partida: monta cuanto antes una combinación que limpie la pantalla.",
    ],
    {
      characters: [who],
      cumulative: { metric: "defeat", oneRun: true, target: 100_000 },
      minMinute: 30,
    },
    { needs: [STONES] }
  );

/** Every secret of the first wave, which Chaos asks for. */
const BEFORE_CHAOS = [
  "young-maria-renard",
  "familiar",
  "innocent-devil",
  "blue-crescent-moon-cornell",
  "ferryman",
  "master-librarian",
  "hammer",
  "wind",
  "stella-lecarde",
  "brauner",
  "soleil-belmont",
  "dario-bossi",
  "dmitrii-blinov",
  "celia-fortner",
  "graham-jones",
  "joachim-armster",
  "walter-bernhard",
  "carmilla",
  "count-olrox",
  "cave-troll",
  "fleaman",
  "axe-armor",
  "frozenshade",
  "succubus",
  "keremet",
  "alamaric-sniper",
  "blackmore",
  "malphas",
  "death",
  "galamoth",
  "megalo-elizabeth-bartley",
  "megalo-olrox",
  "megalo-death",
  "megalo-dracula",
] as const;

export const DLC_SECRETS: Readonly<Record<string, Draft>> = {
  AguniInAgony: castle(
    [
      "Usa solo armas de fuego durante toda la partida y termínala. No cojas selectores de armas.",
    ],
    { items: [{ item: "weapon:raging-fire", level: 1 }], maxWeapons: 1 },
    { pages: ["Template:FireWeaponsList"] }
  ),
  aljibarian: elsewhere(
    "stage:gallo-tower",
    ["Une las cuatro piezas del reloj dentro de la Torre de Gallo."],
    { evolve: ["weapon:clock-tower"] }
  ),
  Awoooooooooo: inStage(
    DIORAMA,
    [
      "Elige el aspecto «Virginia».",
      "Consigue Song of Mana o Mannajja, entra en Providence y derrota a la angustia viviente.",
    ],
    {
      characters: ["character:diva-no-5"],
      items: [{ item: "weapon:song-of-mana", level: 1 }],
    }
  ),
  AzureCroissant: castle(
    ["Derrota a 100.000 enemigos en esta partida con Trinum Custodem."],
    {
      characters: ["character:cornell"],
      cumulative: { metric: "defeat", oneRun: true, target: 100_000 },
      evolve: ["weapon:trinum-custodem"],
      minMinute: 30,
    }
  ),
  BizarreShadeAdventure: castle(
    ["Entra en la parte oculta de la biblioteca y derrota a Blackmore."],
    { characters: ["character:barlowe"] },
    { needs: [usable("relic:scorpion-gate")] }
  ),
  bloodisthicker: elsewhere(CASTLE, [], {
    characters: ["character:nathan-graves"],
    evolve: ["weapon:arch-angle"],
  }),
  BugAndAFeature: inStage(DIORAMA, [
    "Empieza en The Junction, no cruces ningún portal y termina la partida. No vale si es tu primera visita, que empieza en Miyako City.",
  ]),
  CantHoldThemAll: castle(
    ["Ve a la sala derecha de la cueva de cristal y derrota a Joachim."],
    { characters: ["character:sara-trantoul"] },
    { needs: [SERPENT] }
  ),
  CauldronKing: castle(
    ["Sube a lo alto del laboratorio y derrota a Keremet."],
    { characters: ["character:jonathan-morris", "character:charlotte-aulin"] },
    { needs: [BLACK_DISK] }
  ),
  Chupacabra: castle(
    [
      "Derrota a 6000 trolls de las cavernas. En el bosque salen en los minutos 12 y 13.",
    ],
    { cumulative: { metric: "defeat", subject: "Cave Trolls", target: 6000 } }
  ),
  ColdShoulder: castle(
    [
      "Con Jewel Gun, derrota a 100 Frozen Shades en la sala de Joachim, en la cueva de cristal. También vale Gemma Torpor.",
    ],
    {
      cumulative: { metric: "defeat", subject: "Frozen Shades", target: 100 },
      evolve: ["weapon:jewel-gun"],
    },
    { needs: [SERPENT] }
  ),
  dampmage: elsewhere("stage:moongolow", [], {
    evolve: ["weapon:hydro-pump-climax"],
  }),
  DontDisturbDinner: castle(
    [
      "Con Dark Rift, entra en la sala izquierda del comedor y derrota a Olrox.",
    ],
    { items: [{ item: "weapon:dark-rift", level: 1 }] },
    { needs: [BLACK_DISK] }
  ),
  DraculasDungeon: castle([
    "Compra todas las armas del Bibliotecario. Las compras se conservan entre partidas.",
  ]),
  EmbraceTheReaper: megalo("character:death"),
  enviousblade: elsewhere(
    "stage:dairy-plant",
    [
      "Llega al final con seis espadas: por ejemplo Victory Sword, Heaven Sword, Rune Sword, Alucard Swords, Melio Confodere y Claimh Solais.",
    ],
    {
      evolve: [
        "weapon:heaven-sword",
        "weapon:rune-sword",
        "weapon:alucard-swords",
        "weapon:melio-confodere",
      ],
      items: [
        { item: "weapon:victory-sword", level: 1 },
        { item: "weapon:icebrand", level: 1 },
      ],
      minMinute: 30,
    }
  ),
  EveryonesACritic: castle(
    [
      "Con el arcano activo, destruye 100 cuadros sangrientos de la galería con las zonas que crea.",
    ],
    {
      arcanas: ["arcana:blood-astronomia"],
      cumulative: {
        metric: "defeat",
        subject: "Bloody Paintings",
        target: 100,
      },
    }
  ),
  FinalBoss: castle(
    [
      "Derrota fleamen. También cuentan Flea Armor y Flea Rider, y la cuenta se guarda entre partidas.",
      "Desde 3000 hay una posibilidad al terminar cada partida; con 9000 es seguro.",
    ],
    { cumulative: { metric: "defeat", subject: "Fleamen", target: 9000 } }
  ),
  ForgemasterFriends: castle(
    [
      "Consigue dos forjas de familiares en la misma partida: la primera con Candybox y la segunda, la del suelo del acueducto.",
    ],
    {
      characters: ["character:julia-laforeze"],
      items: [
        { item: "weapon:candybox", level: 1 },
        { item: "weapon:familiar-forge", level: 1 },
      ],
    }
  ),
  Friendlevania: castle(
    [
      "Consigue dos forjas de familiares en la misma partida: la primera con Candybox y la segunda, la del suelo del acueducto.",
    ],
    {
      characters: ["character:julia-laforeze"],
      items: [
        { item: "weapon:candybox", level: 1 },
        { item: "weapon:familiar-forge", level: 1 },
      ],
    }
  ),
  gemstonelegacy: elsewhere(
    "stage:inlaid-library",
    ["Minuto 25: derrota a la bruja."],
    { characters: ["character:carrie-fernandez"], minMinute: 25 }
  ),
  GothAngel: castle(
    [
      "Con Stellar Blade, derrota a 100 Amalaric Snipers en lo alto de la catedral.",
    ],
    {
      cumulative: {
        metric: "defeat",
        subject: "Amalaric Snipers",
        target: 100,
      },
      evolve: ["weapon:stellar-blade"],
    }
  ),
  GreatUseOfTime: castle(
    [
      "Recoge las cuatro piezas del reloj, súbelas al máximo y únelas en la torre del reloj.",
    ],
    { minMinute: 10 },
    { needs: [SERPENT] }
  ),
  hehhehheh: castle(
    [
      "Con Rapidus Fio activa y sin dejar de moverte, cruza el foso justo al sur del puente del castillo. Estos personajes vuelan y pueden atravesarlo.",
    ],
    {
      characters: pipe(
        FLIERS,
        Array.filter((id) => id !== "character:ferryman")
      ),
      evolve: ["weapon:rapidus-fio"],
    }
  ),
  hophophophophophophophophophophophophop: elsewhere(
    "stage:mad-forest",
    [
      "Deja que la lengua de Dark Frogamorphosis se coma a 5000 enemigos en la misma partida.",
    ],
    {
      cumulative: {
        metric: "defeat",
        oneRun: true,
        subject: "enemigos comidos por la lengua",
        target: 5000,
      },
      evolve: ["weapon:dark-frogamorphosis"],
    }
  ),
  IceToMeetYou: inStage(
    DIORAMA,
    [
      "Entra en Grelon y derrota al Malevolent Door Spirit con el arcano activo.",
    ],
    {
      arcanas: ["arcana:out-of-bounds"],
      characters: ["character:final-emperor"],
    }
  ),
  IIIIIIIVVVIVIIVIIIIXXXIXIIXIIIXIVXVXVIXVIIXVIIIXIXXXXXI: automatic({
    needs: [
      usable("weapon:endo-gears"),
      usable("weapon:valmanway"),
      ...pipe(
        BEFORE_CHAOS,
        Array.map((name) => usable(`character:${name}`))
      ),
    ],
    steps: [
      "Se concede solo al completar los demás secretos originales de Castlevania.",
    ],
  }),
  inadvertentresurrector: elsewhere(
    "stage:cappella-magna",
    [
      "Compra antes el PowerUp de resurrección: da 1. El arcano da 3 y el tirajisú, que está en el suelo de esta fase, da 2.",
      "Con las 6 resurrecciones, déjate matar siete veces en la misma partida.",
    ],
    {
      characters: ["character:elizabeth-bartley"],
      arcanas: ["arcana:awake"],
      cumulative: { metric: "deaths", oneRun: true, target: 7 },
      items: [{ item: "passive:tirajisu", level: 2 }],
    },
    { pages: ["Revival"] }
  ),
  ismycontrollerbroken: elsewhere(
    "stage:the-bone-zone",
    ["Encuentra a Sketamari, al sur del inicio, y derrótalo."],
    { characters: ["character:shanoa"], modes: ["inverse"] }
  ),
  ItsAllHisFault: castle(
    [
      "Ve al puente entre los edificios delantero y central y derrota a Walter.",
    ],
    { characters: ["character:rinaldo-gandolfi"] },
    { needs: [BLACK_DISK] }
  ),
  Karasuman: castle(["Minuto 25: derrota a Malphas."], {
    characters: ["character:quincy-morris"],
    minMinute: 25,
  }),
  MaidOfMagic: inStage(
    DIORAMA,
    [
      "Recoge 30 gatos. La cuenta se guarda entre partidas.",
      "Consigue Gatti Amari o Vicious Hunger y sal de la partida.",
    ],
    {
      characters: ["character:ameya-aisling"],
      cumulative: { metric: "find", subject: "gatos", target: 30 },
      items: [{ item: "weapon:gatti-amari", level: 1 }],
    }
  ),
  MathiasCronqvist: megalo("character:vlad-tepes-dracula"),
  MenacingHaircut: castle(
    ["Baja a las alcantarillas y derrota a Menace en el lado derecho."],
    { characters: ["character:celia-fortner"] },
    { needs: [BLACK_DISK] }
  ),
  MissAxalotl: castle(
    ["Con Stellar Blade, derrota a 100 Axe Armors en la catedral."],
    {
      cumulative: { metric: "defeat", subject: "Axe Armors", target: 100 },
      evolve: ["weapon:stellar-blade"],
    }
  ),
  nomancandefy: elsewhere(
    "stage:il-molise",
    [
      "Elige un aspecto que empiece con un selector de armas y sáltate la elección: empiezas sin arma.",
      "No derrotes a nadie hasta el minuto 5 y sal de la partida.",
    ],
    {
      characters: [
        "character:jonathan-morris",
        "character:charlotte-jonathan",
        "character:jonathan-charlotte",
      ],
      exclusive: true,
      minMinute: 5,
    }
  ),
  NoSpoilers: castle(
    [
      "Con la salud en estado crítico, activa Burning Alcarde tres veces en la misma partida.",
    ],
    { characters: ["character:eric-lecarde"] }
  ),
  odakira: elsewhere(
    "stage:boss-rash",
    ["Minuto 11: derrota a la Trickster."],
    { characters: ["character:mina-hakuba"], minMinute: 11 }
  ),
  PetrifyinglyEvil: megalo("character:elizabeth-bartley"),
  platonicpartners: castle(["Encuentra a Slogra y Gaibon y derrótalos."], {
    characters: ["character:fleaman"],
  }),
  ProdigalSon: castle(
    [
      "Ve a la galería de arte y derrota a Soleil con el destello de pantalla completa de Sanctuary.",
    ],
    { evolve: ["weapon:sanctuary"] }
  ),
  RockingChair: castle([
    "Gasta más de 42.000 monedas en el Bibliotecario: equivale a 16 armas. El gasto se suma entre partidas.",
  ]),
  rulersword: spell("rulersword"),
  SewardZead: castle(
    ["Sube a la sala del trono y derrota a la Muerte con Clock Tower."],
    {
      characters: ["character:richter-belmont"],
      evolve: ["weapon:clock-tower"],
    },
    {
      needs: [
        SERPENT,
        usable("relic:kings-gate"),
        { _tag: "objective", id: "achievement:TP_Dracula_FindCoffin3" },
      ],
    }
  ),
  SizeMatters: castle(
    ["Ve al centro del laberinto y derrota a Galamoth con Power of Sire."],
    { evolve: ["weapon:power-of-sire"] },
    { needs: [BEAST] }
  ),
  skelenun: elsewhere(
    "stage:the-bone-zone",
    [
      "Derrota a 10.000 Scarleton y Skulorosso. También salen en la Torre de Gallo.",
    ],
    {
      cumulative: {
        metric: "defeat",
        subject: "Scarleton y Skulorosso",
        target: 10_000,
      },
    }
  ),
  ThatsNotLisa: castle(
    [
      "Entra en la sala de la galería donde está Dominus Anger y derrota a la súcubo con Nightmare.",
    ],
    { evolve: ["weapon:nightmare"] },
    { needs: [BEAST] }
  ),
  TheOtherCount: megalo("character:count-olrox"),
  theysmelldifferent: automatic({
    collected: [
      "weapon:million-cut",
      "weapon:ninth-circle",
      "weapon:dies-irae",
      "weapon:kardia-phlegeton",
      "weapon:lapiste-tepisto",
      "weapon:claimh-solais",
      "weapon:darkness-illusion",
      "weapon:carnage-heart",
      "weapon:hydro-pump-climax",
      "weapon:arch-angle",
      "weapon:spirit-of-light",
      "weapon:power-of-lire",
      "weapon:legacy-of-death-soul-river",
      "weapon:vjaya-sisters",
      "weapon:venus-crescent",
      "weapon:dark-frogamorphosis",
    ],
    needs: [PILE_OF_SECRETS],
    steps: [
      "Se concede solo al descubrir las 16 fusiones de las armas del Bibliotecario.",
    ],
  }),
  Twinnado: castle(
    [
      "Sube a la torre del reloj, entre Abaddon y el metaglio derecho, y derrota a Stella y Loretta con el destello de pantalla completa de Sanctuary.",
    ],
    { evolve: ["weapon:sanctuary"] },
    { needs: [usable("relic:capra-gate")] }
  ),
  UmbralEclipse: castle([
    "Derrota a 22 jefes distintos en la misma partida. Cuentan los de los glifos del castillo y los que llegan por minuto.",
  ]),
  vaccuumproserpina: elsewhere(CASTLE, [], {
    characters: ["character:simon-belmont"],
    evolve: ["weapon:venus-crescent"],
  }),
  WeepingMask: castle(
    ["Ve al este del portón capra y derrota a Carmilla con Nightmare."],
    { evolve: ["weapon:nightmare"] },
    { needs: [BLACK_DISK, usable("relic:capra-gate")] }
  ),
  WhatWouldYouSpendItOn: castle(
    [
      "Lleva seis evoluciones de armas de Castlevania de la lista de Coat of Arms y llega al límite de tiempo.",
    ],
    {
      evolve: [
        "weapon:bwaka-knife",
        "weapon:yagyu-shuriken",
        "weapon:long-inus",
        "weapon:wrecking-ball",
        "weapon:stellar-blade",
        "weapon:the-rpg",
      ],
      minMinute: 30,
    }
  ),
  WithLight: castle([], { evolve: ["weapon:universitas"] }),
  YourFaultForBeingSoMean: castle(
    ["Con el arcano activo, une las dos aves en Vandalier."],
    {
      arcanas: ["arcana:gemini"],
      characters: ["character:maria-renard"],
      evolve: ["weapon:vandalier"],
    }
  ),
  abouttimeyoushowedup: castle(
    [
      "Minuto 30: sigue jugando y derrota a Zephyr en la base de la torre del reloj derecha.",
    ],
    {
      characters: ["character:soma-cruz"],
      minMinute: 30,
      modes: ["endless"],
    }
  ),
};
