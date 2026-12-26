import type { Catalog } from "#contracts";

import type { Draft } from "../scripts/lib/Draft.ts";
import { usable } from "../scripts/lib/Draft.ts";
import {
  adventure,
  automatic,
  BLACK_DISK,
  CASTLE,
  hyperBoss,
  inStage,
  PILE_OF_SECRETS,
} from "./kit.ts";

const MANOR = "stage:red-moon-manor";
const DIORAMA = "stage:emerald-diorama";
const DIVA: readonly Catalog.EntityId[] = ["character:diva-no-5"];

const KINGS_GATE = usable("relic:kings-gate");
/** Beating a boss of the castle with somebody. */
const castleBoss = (
  who: Catalog.EntityId,
  step: string,
  needs: readonly Catalog.Requirement[] = []
): Draft => inStage(CASTLE, [step], { characters: [who] }, { needs });

const inCastle = (
  step: string,
  needs: readonly Catalog.Requirement[] = []
): Draft => inStage(CASTLE, [step], {}, { needs });

const sevenOf = (
  pickup: Catalog.EntityId,
  name: string,
  gate: Catalog.EntityId
): Draft =>
  inStage(
    CASTLE,
    [
      `Break light sources until you pick up 7 ${name}. The count carries over between runs.`,
    ],
    { cumulative: { metric: "find", subject: pickup, target: 7 } },
    { collects: pickup, luck: "some", needs: [usable(gate)] }
  );

const lines = (
  what: string,
  collected: readonly Catalog.EntityId[],
  needs: readonly Catalog.Requirement[] = []
): Draft =>
  automatic({
    collected,
    needs,
    steps: [
      `Granted automatically once you have evolved ${what}. It does not need to happen in a single run.`,
    ],
  });

/** The map turns around in this mode, and so do the directions. */
const inverseBoss = (
  step: string,
  characters?: readonly Catalog.EntityId[]
): Draft =>
  inStage(DIORAMA, [step], {
    modes: ["inverse"],
    ...(characters !== undefined && { characters }),
  });

const disk = (name: string): Draft =>
  inStage("stage:moongolow", [
    `Collect 50,000 coins, go to the left side of the map and buy ${name} from Xanthia.`,
  ]);

export const DLC_ACHIEVEMENTS: Readonly<Record<string, Draft>> = {
  BMN13_UniteFire: {
    collects: "weapon:firestall",
    run: {
      characters: ["character:sargon"],
      evolve: ["weapon:firestall"],
      items: [{ item: "passive:velvet-dodecahedron", level: 1 }],
    },
  },
  BMN15_Die7TimesWithFool: {
    run: {
      characters: ["character:nameless-fool"],
      cumulative: { metric: "deaths", target: 7 },
    },
    steps: ["Let yourself be killed. Deaths add up across runs."],
  },
  BMN19_DefeatAllBosses: inStage(MANOR, [
    "Enter the mansion and defeat Ashtart.",
    "Press the button in the north, above Descent Into Misery, and defeat Sargon.",
    "Enter the maze and defeat Congregation.",
    "Use the pentagram in the center of the maze and defeat Baal'Thasar at the end. Leave it for last: the run ends when you beat it.",
  ]),
  BMN20_BreakStatue: inStage(
    MANOR,
    [
      "Go to the graveyard, at the bottom left of the map, and hit the statue of Kujata with 108 Responsive Prayers until it breaks. 108 Bocce also works, but Road to Heaven does not.",
    ],
    { items: [{ item: "weapon:108-responsive-prayers", level: 1 }] }
  ),
  BMN21_DefeatBaal: inStage(MANOR, [
    "Enter the maze, use the pentagram in the center and defeat Baal'Thasar at the end. The run ends when you beat it.",
  ]),
  BMN23_EvolveBlackenFirmam: {
    collects: "weapon:damnation",
    run: {
      characters: ["character:baalthasar"],
      evolve: ["weapon:damnation"],
      items: [{ item: "passive:velvet-dodecahedron", level: 1 }],
    },
  },
  BMN24_25MinuteBoss: hyperBoss(MANOR, "Batti Lei"),
  BMN25_FindMap_Bloodmoon: inStage(MANOR, [
    "Go northeast from the start, pass the first door and pick up the map.",
  ]),
  CHAL14_KillOneWithYellow: {
    run: {
      arcanas: ["arcana:sarabande-of-healing"],
      characters: ["character:ghost-lino"],
      cumulative: { metric: "defeat", target: 1 },
    },
    steps: [
      "Lino's weapons deal no damage. With the arcana active, every heal from the Lifesign Scan hurts nearby enemies: stay next to one until it dies.",
    ],
  },
  CHAL19_DefeatBoss25: hyperBoss("stage:polus-replica", "the Suspicious Eyes"),
  CHAL20_FindMap: inStage("stage:polus-replica", [
    "Go to the room with the table, in the southeast, and pick up the map.",
  ]),
  CompleteAdv_OdeToCastlevania: adventure("Ode to Castlevania", [BLACK_DISK]),
  EME_DefeatBoss1Inverse: inverseBoss(
    "Enter Miyako City and defeat the Divine Wood Spirit."
  ),
  EME_DefeatBoss25m: inStage(
    DIORAMA,
    [
      "Minute 25: defeat the Cursed Monarch. It appears wherever you are on the map.",
    ],
    { minMinute: 25 }
  ),
  EME_DefeatBoss2Inverse: inverseBoss(
    "Enter Witchdom Pulchra and defeat the Earth Dragon.",
    ["character:tsunanori-mido"]
  ),
  EME_DefeatBoss3Inverse: inverseBoss(
    "Enter Grelon and defeat the Final Emperor's demon form.",
    ["character:bonnie-blair", "character:formina-franklyn"]
  ),
  EME_DefeatBoss4Inverse: inverseBoss(
    "Enter Avalon and defeat the Iron Maiden.",
    ["character:ameya-aisling"]
  ),
  EME_DefeatBoss5Inverse: inverseBoss(
    "Enter Yomi and defeat the Specter of Iwanaga-hime.",
    ["character:siugnas"]
  ),
  EME_DefeatBoss6Inverse: inverseBoss(
    "Enter Providence and defeat Living Anguish.",
    DIVA
  ),
  EME_FindCoffin1: inStage(DIORAMA, [
    "Enter Miyako City, in the north, and open the coffin. You start there on your first visit.",
  ]),
  EME_FindCoffin2: inStage(DIORAMA, [
    "Enter Providence, in the south, and open the coffin.",
  ]),
  EME_FindEmeraldDisk: disk("the Emerald Disk"),
  EME_MechDefeatAllBosses: inStage(
    DIORAMA,
    [
      "Go through the six portals in The Junction and defeat the boss of each world in a single run. The one in the center and the minute 25 one do not count.",
    ],
    { characters: DIVA }
  ),
  EME_MechDefeatAllBossesInverse: inverseBoss(
    "Go through the six portals in The Junction and defeat the boss of each world in a single run. The one in the center and the minute 25 one do not count.",
    DIVA
  ),
  EME_MechSkinM: {
    luck: "some",
    run: { characters: DIVA },
    steps: [
      'Choose the "Retro Pod" skin and play until you glimmer 7 techs.',
      "To go faster, let your health drop to a critical level: while Showstopper lasts, every activation glimmers.",
    ],
  },
  EME_MechSkinT: {
    luck: "some",
    run: { characters: DIVA },
    steps: [
      'Choose the "Virginia" skin and play until you glimmer 11 techs.',
      "To go faster, let your health drop to a critical level: while Showstopper lasts, every activation glimmers.",
    ],
  },
  FB_10_Find__Coffin: inStage("stage:hectic-highway", [
    "Follow the highway to the coffin and open it.",
  ]),
  FB_21_SurvivHoming: {
    run: { characters: ["character:stanley"], minMinute: 15 },
  },
  FB_26_DefeatSpecial: inStage(
    "stage:neo-galuga",
    [
      "From minute 27, go to the top right corner of the city and step on the red plate: Big Fuzz appears. Defeat him.",
    ],
    { minMinute: 27 },
    { pages: ["Big Fuzz"] }
  ),
  FB_29_DefeatBoss: hyperBoss("stage:neo-galuga", "Taka"),
  FB_30_Find__Map: inStage("stage:neo-galuga", [
    "Go east and pick up the map in the middle of the third bridge.",
  ]),
  FOSC10_BreakSeal1: inStage(
    "stage:lake-foscari",
    ["Carry Millionaire to the green crystal and break it with that weapon."],
    {
      characters: ["character:keitha-muort"],
      evolve: ["weapon:millionaire"],
    }
  ),
  FOSC11_BreakSeal2: inStage(
    "stage:abyss-foscari",
    ["Carry Legionnaire to the red crystal and break it with that weapon."],
    {
      characters: ["character:maruto-cuts"],
      evolve: ["weapon:legionnaire"],
    }
  ),
  FOSC12_BreakSeal3: inStage(
    "stage:abyss-foscari",
    [
      "Carry SpellStrom to the blue crystal and break it with that weapon. The blue one only appears after you break the red one.",
    ],
    {
      characters: ["character:eleanor-uziron"],
      evolve: ["weapon:spellstrom"],
    },
    { needs: [{ _tag: "objective", id: "achievement:FOSC11_BreakSeal2" }] }
  ),
  FOSC20_DefeatBossLake: hyperBoss("stage:lake-foscari", "the Avatar of Gaea"),
  FOSC21_DefeatBossAbyss: inStage(
    "stage:abyss-foscari",
    [
      "Find Je-Ne-Viv and defeat her. She only appears after you break the blue crystal.",
    ],
    {},
    { needs: [{ _tag: "objective", id: "achievement:FOSC12_BreakSeal3" }] }
  ),
  FOSC22_FindMap_Foscari: inStage("stage:lake-foscari", [
    "Go northeast, to the hidden and guarded area, and pick up the map.",
  ]),
  LEM_DefeatBoss: hyperBoss("stage:ante-chamber", "the Crimson Heart"),
  LEM_FindJokerDisc: disk("the Joker Disk"),
  MOON14_FindNightSword: inStage(
    "stage:mt-moonspell",
    [
      "Go north from the start and pick up the sword at the end of the outer mountain path.",
    ],
    {},
    { collects: "weapon:night-sword" }
  ),
  MOON16_DefeatBossRuins: hyperBoss("stage:mt-moonspell", "Orochimario"),
  MOON18_FindMap_Moonspell: inStage("stage:mt-moonspell", [
    "Go northeast and pick up the map in the village house.",
  ]),
  MOON24_FindPearlMagatama: inStage(
    "stage:mt-moonspell",
    ["Pick up the Pearl Magatama from the floor of the map."],
    {},
    { collects: "passive:pearl-magatama" }
  ),
  MOON25_EvolveFestiveWinds: {
    collects: "weapon:argent-flow",
    run: {
      characters: ["character:miang-moonspell"],
      evolve: ["weapon:argent-flow"],
      items: [{ item: "passive:pearl-magatama", level: 1 }],
    },
  },
  TP_Alucard_Boss3: castleBoss(
    "character:trevor-belmont",
    "Enter the art gallery and defeat the Doppelganger.",
    [usable("relic:stallion-gate")]
  ),
  TP_Carrie_Custos: {
    collects: "weapon:trinum-custodem",
    needs: [BLACK_DISK],
    run: { evolve: ["weapon:trinum-custodem"] },
  },
  TP_Charlotte_Mirrors: sevenOf(
    "pickup:mirror-of-truth",
    "Mirrors of Truth",
    "relic:capra-gate"
  ),
  TP_Dracula_FindCoffin3: castleBoss(
    "character:richter-belmont",
    "Climb to the throne room, behind the King's Gate, watch the scene and open the coffin.",
    [KINGS_GATE]
  ),
  TP_Hector_KarmaCoins: sevenOf(
    "pickup:karma-coin",
    "Karma Coins",
    "relic:scorpion-gate"
  ),
  TP_Hyper_Castle: hyperBoss(CASTLE, "Malphas"),
  TP_John_EvoSpells: lines("the four elemental spells", [
    "weapon:salamender",
    "weapon:cocytus",
    "weapon:pneuma-tempestas",
    "weapon:gemma-torpor",
  ]),
  TP_Julius_FindCoffin2: inStage(
    CASTLE,
    [
      "Enter the library, northeast of the start, and go to the far end. The red crack in the west wall leads to the hidden room: open the coffin.",
    ],
    {},
    { needs: [usable("relic:scorpion-gate")] }
  ),
  TP_Leon_FindCoffin1: inCastle(
    "Go northeast from the start, to the castle drawbridge, and open the coffin next to the Tirajisú."
  ),
  TP_Maria_unlock: {
    needs: [usable("character:shanoa"), usable("character:juste-belmont")],
    run: {
      characters: ["character:shanoa", "character:juste-belmont"],
      cumulative: { metric: "complete", target: 2 },
      minMinute: 30,
    },
    steps: [
      "Complete any stage with Shanoa and, in another run, any stage with Juste Belmont.",
    ],
  },
  TP_Reinhardt_FindCoffin4: inCastle(
    "Go down to the lower part of the castle, which the Black Disk opens, and open the coffin.",
    [BLACK_DISK]
  ),
  TP_Relic_BlackDisk: castleBoss(
    "character:richter-belmont",
    "Climb to the throne room and defeat Death: it drops the Black Disk.",
    [
      KINGS_GATE,
      { _tag: "objective", id: "achievement:TP_Dracula_FindCoffin3" },
    ]
  ),
  TP_Relic_CastleMap: inCastle(
    "Go to the southwest of the forest, west of the stone rose, and pick up the map."
  ),
  TP_Relic_EbonyCrimsonStone: inCastle(
    "Go to the far southeast of the castle and defeat Legion.",
    [PILE_OF_SECRETS, usable("relic:beast-gate")]
  ),
  TP_Relic_LibrarianCard: inCastle(
    "Go down through the forest south of the start, turn east where the path turns, cross the row of trees and defeat the Treant on its glyph.",
    [PILE_OF_SECRETS]
  ),
  TP_Relic_PileOfSecrets: inCastle(
    "Go to the far northwest of the castle and defeat Beelzebub. Its door requires all six gates.",
    [
      BLACK_DISK,
      KINGS_GATE,
      usable("relic:serpent-gate"),
      usable("relic:beast-gate"),
    ]
  ),
  TP_Selector_Candybox: automatic({
    collected: [
      "weapon:morning-star",
      "weapon:belnades-spellbook",
      "weapon:coat-of-arms",
      "weapon:ebony-diabologue",
      "weapon:spectral-sword",
    ],
    steps: [
      "Granted automatically once you have used the five Castlevania weapon selectors.",
    ],
  }),
  TP_Selector_CoatOfArms: lines("the 16 vampire killing tools", [
    "weapon:bloody-tear",
    "weapon:death-spiral",
    "weapon:thousand-edge",
    "weapon:la-borra",
    "weapon:no-future",
    "weapon:unholy-vespers",
    "weapon:heaven-sword",
    "weapon:thunder-loop",
    "weapon:bwaka-knife",
    "weapon:yagyu-shuriken",
    "weapon:long-inus",
    "weapon:wrecking-ball",
    "weapon:stellar-blade",
    "weapon:jewel-gun",
    "weapon:the-rpg",
    "weapon:meal-ticket",
  ]),
  TP_Selector_Diabologue: lines("the 8 glyphs all the way", [
    "weapon:melio-confodere",
    "weapon:acerbatus",
    "weapon:rapidus-fio",
    "weapon:vol-luminatio",
    "weapon:vol-umbra",
    "weapon:nitesco",
    "weapon:trinum-custodem",
    "weapon:power-of-sire",
  ]),
  TP_Selector_FamiliarForge: inStage(
    CASTLE,
    ["Go down to the aqueduct and pick up the Familiar Forge."],
    {},
    { collects: "weapon:familiar-forge", needs: [BLACK_DISK] }
  ),
  TP_Selector_MorningStar: lines("the 8 magic whips", [
    "weapon:vampire-killer",
    "weapon:crissaegrim-tip",
    "weapon:hydrostormer-tip",
    "weapon:spirit-tornado-tip",
    "weapon:mormegil-tip",
    "weapon:daybreaker-tip",
    "weapon:cross-crasher-tip",
    "weapon:aurablaster-tip",
  ]),
  TP_Selector_SpectralSword: lines("the 8 magic weapons", [
    "weapon:alucard-swords",
    "weapon:rune-sword",
    "weapon:thunderbolt-spear",
    "weapon:gungnir-souris",
    "weapon:stamazza",
    "weapon:moon-rod",
    "weapon:dark-iron-shield",
    "weapon:sacred-beasts-tower-shield",
  ]),
  TP_Selector_Spellbook: lines("the 8 spells", [
    "weapon:salamender",
    "weapon:cocytus",
    "weapon:pneuma-tempestas",
    "weapon:gemma-torpor",
    "weapon:tenebris-tonitrus",
    "weapon:keremet-morbus",
    "weapon:sanctuary",
    "weapon:nightmare",
  ]),
  TP_Shanoa_EvoTwo: {
    run: { evolve: ["weapon:wrecking-ball", "weapon:thunderbolt-spear"] },
  },
  TP_Soma_Boss5: castleBoss(
    "character:julius-belmont",
    "Go down to the basement of the central building, below the library and right above the Capra Gate, and defeat Gergoth.",
    [usable("relic:scorpion-gate")]
  ),
  TP_Sonia_HeartRefresh: sevenOf(
    "pickup:heart-refresh",
    "Heart Refreshes",
    "relic:stallion-gate"
  ),
  TP_Sypha_EvoDragonwater: castleBoss(
    "character:grant-danasty",
    "Go to the west of the castle, to the corridor left of the first portal. Step on the skull plate and defeat Gaibon; step on it again and defeat Slogra.",
    [usable("relic:stallion-gate")]
  ),
  TP_Teleport1: inCastle(
    "Cross the first corridor of the castle, defeat the Giant Bat at the end and pick up the Stallion Gate."
  ),
  TP_Teleport2: inCastle(
    "Go to the southeast of the laboratory, defeat the Puppet Master and pick up the Scorpion Gate.",
    [usable("relic:stallion-gate")]
  ),
  TP_Teleport3: inCastle(
    "Go to the southeast of the library, defeat Paranoia and pick up the Capra Gate.",
    [usable("relic:scorpion-gate")]
  ),
  TP_Teleport4: inCastle(
    "Climb to the top of the clock tower, defeat Abaddon and pick up the King's Gate.",
    [usable("relic:capra-gate")]
  ),
  TP_Teleport5: inCastle(
    "Go down to the sewers, defeat Menace on the right side and pick up the Serpent Gate.",
    [BLACK_DISK]
  ),
  TP_Teleport6: inCastle(
    "Go to the banquet hall, defeat Eligor and pick up the Beast Gate.",
    [BLACK_DISK, usable("relic:serpent-gate")]
  ),
  TP_Trevor_Boss1: castleBoss(
    "character:leon-belmont",
    "Enter the castle through the front door and defeat the Giant Medusa Head at the end of the corridor."
  ),
  TP_Vincent_Spells: lines(
    "Fulgur and Keremet Bubbles",
    ["weapon:tenebris-tonitrus", "weapon:keremet-morbus"],
    [BLACK_DISK]
  ),
  TP_Yoko_Boss4: castleBoss(
    "character:soma-cruz",
    "Climb to the top of the clock tower and defeat Abaddon.",
    [usable("relic:capra-gate")]
  ),
};
