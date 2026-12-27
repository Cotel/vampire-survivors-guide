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
      "Defeat 100,000 enemies in this run: get a screen-clearing build going as early as possible.",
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
      "Use only fire weapons throughout the run and finish it. Do not pick up weapon selectors.",
    ],
    { items: [{ item: "weapon:raging-fire", level: 1 }], maxWeapons: 1 },
    { pages: ["Template:FireWeaponsList"] }
  ),
  aljibarian: elsewhere(
    "stage:gallo-tower",
    ["Unite the four clock pieces inside Gallo Tower."],
    { evolve: ["weapon:clock-tower"] }
  ),
  Awoooooooooo: inStage(
    DIORAMA,
    [
      'Choose the "Virginia" skin.',
      "Get Song of Mana or Mannajja, enter Providence and defeat Living Anguish.",
    ],
    {
      characters: ["character:diva-no-5"],
      items: [{ item: "weapon:song-of-mana", level: 1 }],
    }
  ),
  AzureCroissant: castle(
    ["Defeat 100,000 enemies in this run with Trinum Custodem."],
    {
      characters: ["character:cornell"],
      cumulative: { metric: "defeat", oneRun: true, target: 100_000 },
      evolve: ["weapon:trinum-custodem"],
      minMinute: 30,
    }
  ),
  BizarreShadeAdventure: castle(
    ["Enter the hidden part of the library and defeat Blackmore."],
    { characters: ["character:barlowe"] },
    { needs: [usable("relic:scorpion-gate")] }
  ),
  bloodisthicker: elsewhere(CASTLE, [], {
    characters: ["character:nathan-graves"],
    evolve: ["weapon:arch-angle"],
  }),
  BugAndAFeature: inStage(DIORAMA, [
    "Start in The Junction, do not cross any portal and finish the run. It does not count on your first visit, which starts in Miyako City.",
  ]),
  CantHoldThemAll: castle(
    ["Go to the right room of the crystal cave and defeat Joachim."],
    { characters: ["character:sara-trantoul"] },
    { needs: [SERPENT] }
  ),
  CauldronKing: castle(
    ["Climb to the top of the laboratory and defeat Keremet."],
    { characters: ["character:jonathan-morris", "character:charlotte-aulin"] },
    { needs: [BLACK_DISK] }
  ),
  Chupacabra: castle(
    [
      "Defeat 6,000 Cave Trolls. In the forest they appear at minutes 12 and 13.",
    ],
    { cumulative: { metric: "defeat", subject: "Cave Trolls", target: 6000 } }
  ),
  ColdShoulder: castle(
    [
      "With Jewel Gun, defeat 100 Frozen Shades in Joachim's room, in the crystal cave. Gemma Torpor also works.",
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
      "With Dark Rift, enter the left room of the dining hall and defeat Olrox.",
    ],
    { items: [{ item: "weapon:dark-rift", level: 1 }] },
    { needs: [BLACK_DISK] }
  ),
  DraculasDungeon: castle([
    "Buy every weapon from the Master Librarian. Purchases carry over between runs.",
  ]),
  EmbraceTheReaper: megalo("character:death"),
  enviousblade: elsewhere(
    "stage:dairy-plant",
    [
      "Reach the end with six swords: for example Victory Sword, Heaven Sword, Rune Sword, Alucard Swords, Melio Confodere and Claimh Solais.",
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
      "With the arcana active, destroy 100 Bloody Paintings in the gallery with the zones it creates.",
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
      "Defeat Fleamen. Flea Armor and Flea Rider also count, and the count carries over between runs.",
      "From 3,000 there is a chance at the end of each run; with 9,000 it is guaranteed.",
    ],
    { cumulative: { metric: "defeat", subject: "Fleamen", target: 9000 } }
  ),
  ForgemasterFriends: castle(
    [
      "Get two Familiar Forges in a single run: the first with Candybox and the second from the floor of the aqueduct.",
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
      "Get two Familiar Forges in a single run: the first with Candybox and the second from the floor of the aqueduct.",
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
    ["Minute 25: defeat the Hag."],
    { characters: ["character:carrie-fernandez"], minMinute: 25 }
  ),
  GothAngel: castle(
    [
      "With Stellar Blade, defeat 100 Amalaric Snipers at the top of the cathedral.",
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
      "Pick up the four clock pieces, max them out and unite them in the clock tower.",
    ],
    { minMinute: 10 },
    { needs: [SERPENT] }
  ),
  hehhehheh: castle(
    [
      "With Rapidus Fio active and without stopping, cross the moat just south of the castle bridge. These characters fly and can go over it.",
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
      "Let the tongue of Dark Frogamorphosis eat 5,000 enemies in a single run.",
    ],
    {
      cumulative: {
        metric: "defeat",
        oneRun: true,
        subject: "enemies eaten by the tongue",
        target: 5000,
      },
      evolve: ["weapon:dark-frogamorphosis"],
    }
  ),
  IceToMeetYou: inStage(
    DIORAMA,
    [
      "Enter Grelon and defeat the Malevolent Door Spirit with the arcana active.",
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
      "Granted automatically once you complete the other original Castlevania secrets.",
    ],
  }),
  inadvertentresurrector: elsewhere(
    "stage:cappella-magna",
    [
      "First buy the Revival PowerUp: it gives 1. The arcana gives 3 and the Tirajisú, on the floor of this stage, gives 2.",
      "With all 6 revivals, let yourself be killed seven times in a single run.",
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
    ["Find Sketamari, south of the start, and defeat it."],
    { characters: ["character:shanoa"], modes: ["inverse"] }
  ),
  ItsAllHisFault: castle(
    [
      "Go to the bridge between the front and central buildings and defeat Walter.",
    ],
    { characters: ["character:rinaldo-gandolfi"] },
    { needs: [BLACK_DISK] }
  ),
  Karasuman: castle(["Minute 25: defeat Malphas."], {
    characters: ["character:quincy-morris"],
    minMinute: 25,
  }),
  MaidOfMagic: inStage(
    DIORAMA,
    [
      "Pick up 30 cats. The count carries over between runs.",
      "Get Gatti Amari or Vicious Hunger and quit the run.",
    ],
    {
      characters: ["character:ameya-aisling"],
      cumulative: { metric: "find", subject: "gatos", target: 30 },
      items: [{ item: "weapon:gatti-amari", level: 1 }],
    }
  ),
  MathiasCronqvist: megalo("character:vlad-tepes-dracula"),
  MenacingHaircut: castle(
    ["Go down to the sewers and defeat Menace on the right side."],
    { characters: ["character:celia-fortner"] },
    { needs: [BLACK_DISK] }
  ),
  MissAxalotl: castle(
    ["With Stellar Blade, defeat 100 Axe Armors in the cathedral."],
    {
      cumulative: { metric: "defeat", subject: "Axe Armors", target: 100 },
      evolve: ["weapon:stellar-blade"],
    }
  ),
  nomancandefy: elsewhere(
    "stage:il-molise",
    [
      "Choose a skin that starts with a weapon selector and skip the choice: you start with no weapon.",
      "Do not defeat anyone until minute 5, then quit the run.",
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
      "With your health at a critical level, activate Burning Alcarde three times in a single run.",
    ],
    { characters: ["character:eric-lecarde"] }
  ),
  odakira: elsewhere("stage:boss-rash", ["Minute 11: defeat The Trickster."], {
    characters: ["character:mina-hakuba"],
    minMinute: 11,
  }),
  PetrifyinglyEvil: megalo("character:elizabeth-bartley"),
  platonicpartners: castle(["Find Slogra and Gaibon and defeat them."], {
    characters: ["character:fleaman"],
  }),
  ProdigalSon: castle(
    [
      "Go to the art gallery and defeat Soleil with the full-screen flash of Sanctuary.",
    ],
    { evolve: ["weapon:sanctuary"] }
  ),
  RockingChair: castle([
    "Spend more than 42,000 coins at the Master Librarian: that equals 16 weapons. Spending adds up across runs.",
  ]),
  rulersword: spell("rulersword"),
  SewardZead: castle(
    ["Climb to the throne room and defeat Death with Clock Tower."],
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
    ["Go to the center of the maze and defeat Galamoth with Power of Sire."],
    { evolve: ["weapon:power-of-sire"] },
    { needs: [BEAST] }
  ),
  skelenun: elsewhere(
    "stage:the-bone-zone",
    [
      "Defeat 10,000 Scarleton and Skulorosso. They also appear in Gallo Tower.",
    ],
    {
      cumulative: {
        metric: "defeat",
        subject: "Scarleton and Skulorosso",
        target: 10_000,
      },
    }
  ),
  ThatsNotLisa: castle(
    [
      "Enter the gallery room where Dominus Anger is and defeat the Succubus with Nightmare.",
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
      "Granted automatically once you discover the 16 unions of the Master Librarian's weapons.",
    ],
  }),
  Twinnado: castle(
    [
      "Climb the clock tower, between Abaddon and Metaglio Right, and defeat Stella and Loretta with the full-screen flash of Sanctuary.",
    ],
    { evolve: ["weapon:sanctuary"] },
    { needs: [usable("relic:capra-gate")] }
  ),
  UmbralEclipse: castle([
    "Defeat 22 different bosses in a single run. Bosses from the castle glyphs and timed bosses both count.",
  ]),
  vaccuumproserpina: elsewhere(CASTLE, [], {
    characters: ["character:simon-belmont"],
    evolve: ["weapon:venus-crescent"],
  }),
  WeepingMask: castle(
    ["Go east of the Capra Gate and defeat Carmilla with Nightmare."],
    { evolve: ["weapon:nightmare"] },
    { needs: [BLACK_DISK, usable("relic:capra-gate")] }
  ),
  WhatWouldYouSpendItOn: castle(
    [
      "Carry six evolutions of Castlevania weapons from the Coat of Arms list and reach the time limit.",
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
    ["With the arcana active, unite the two birds into Vandalier."],
    {
      arcanas: ["arcana:gemini"],
      characters: ["character:maria-renard"],
      evolve: ["weapon:vandalier"],
    }
  ),
  abouttimeyoushowedup: castle(
    [
      "Minute 30: keep playing and defeat Zephyr at the base of the right clock tower.",
    ],
    {
      characters: ["character:soma-cruz"],
      minMinute: 30,
      modes: ["endless"],
    }
  ),
};
