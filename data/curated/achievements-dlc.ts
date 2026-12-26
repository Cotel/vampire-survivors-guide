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
      `Rompe fuentes de luz hasta recoger 7 ${name}. La cuenta se guarda entre partidas.`,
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
      `Se concede solo al haber hecho evolucionar ${what}. No hace falta que sea en la misma partida.`,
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
    `Reúne 50.000 monedas, ve al lado izquierdo del mapa y compra ${name} a Xanthia.`,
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
    steps: ["Déjate matar. Las muertes se suman entre partidas."],
  },
  BMN19_DefeatAllBosses: inStage(MANOR, [
    "Entra en la mansión y derrota a Ashtart.",
    "Pulsa el botón del norte, encima de Descent Into Misery, y derrota a Sargon.",
    "Entra en el laberinto y derrota a Congregación.",
    "Usa el pentagrama del centro del laberinto y derrota a Baal'Thasar al final. Déjalo para el último: al vencerlo termina la partida.",
  ]),
  BMN20_BreakStatue: inStage(
    MANOR,
    [
      "Ve al cementerio, abajo a la izquierda del mapa, y golpea la estatua de Kujata con 108 plegarias con respuesta hasta romperla. También vale 108 bocce, pero no Road to Heaven.",
    ],
    { items: [{ item: "weapon:108-responsive-prayers", level: 1 }] }
  ),
  BMN21_DefeatBaal: inStage(MANOR, [
    "Entra en el laberinto, usa el pentagrama del centro y derrota a Baal'Thasar al final. Al vencerlo termina la partida.",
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
    "Ve al noreste del inicio, pasa la primera puerta y recoge el mapa.",
  ]),
  CHAL14_KillOneWithYellow: {
    run: {
      arcanas: ["arcana:sarabande-of-healing"],
      characters: ["character:ghost-lino"],
      cumulative: { metric: "defeat", target: 1 },
    },
    steps: [
      "Lino no hace daño con sus armas. Con el arcano activo, cada cura de su Escáner médico hiere a los enemigos cercanos: quédate junto a uno hasta que muera.",
    ],
  },
  CHAL19_DefeatBoss25: hyperBoss("stage:polus-replica", "los ojos recelosos"),
  CHAL20_FindMap: inStage("stage:polus-replica", [
    "Ve a la sala de la mesa, al sureste, y recoge el mapa.",
  ]),
  CompleteAdv_OdeToCastlevania: adventure("Oda a Castlevania", [BLACK_DISK]),
  EME_DefeatBoss1Inverse: inverseBoss(
    "Entra en Miyako City y derrota al espíritu divino de la madera."
  ),
  EME_DefeatBoss25m: inStage(
    DIORAMA,
    [
      "Minuto 25: derrota al Cursed Monarch. Aparece estés donde estés del mapa.",
    ],
    { minMinute: 25 }
  ),
  EME_DefeatBoss2Inverse: inverseBoss(
    "Entra en Witchdom Pulchra y derrota al dragón tierra.",
    ["character:tsunanori-mido"]
  ),
  EME_DefeatBoss3Inverse: inverseBoss(
    "Entra en Grelon y derrota a la forma demoniaca del emperador final.",
    ["character:bonnie-blair", "character:formina-franklyn"]
  ),
  EME_DefeatBoss4Inverse: inverseBoss(
    "Entra en Avalon y derrota a la dama de hierro.",
    ["character:ameya-aisling"]
  ),
  EME_DefeatBoss5Inverse: inverseBoss(
    "Entra en Yomi y derrota al espectro de Iwanaga-hime.",
    ["character:siugnas"]
  ),
  EME_DefeatBoss6Inverse: inverseBoss(
    "Entra en Providence y derrota a la angustia viviente.",
    DIVA
  ),
  EME_FindCoffin1: inStage(DIORAMA, [
    "Entra en Miyako City, al norte, y abre el ataúd. En la primera visita empiezas ahí.",
  ]),
  EME_FindCoffin2: inStage(DIORAMA, [
    "Entra en Providence, al sur, y abre el ataúd.",
  ]),
  EME_FindEmeraldDisk: disk("el disco esmeralda"),
  EME_MechDefeatAllBosses: inStage(
    DIORAMA,
    [
      "Pasa por los seis portales de The Junction y derrota al jefe de cada mundo en la misma partida. El del centro y el del minuto 25 no cuentan.",
    ],
    { characters: DIVA }
  ),
  EME_MechDefeatAllBossesInverse: inverseBoss(
    "Pasa por los seis portales de The Junction y derrota al jefe de cada mundo en la misma partida. El del centro y el del minuto 25 no cuentan.",
    DIVA
  ),
  EME_MechSkinM: {
    luck: "some",
    run: { characters: DIVA },
    steps: [
      "Elige el aspecto «Retrocápsula» y juega hasta vislumbrar 7 técnicas.",
      "Para ir más rápido, deja que tu vida baje a nivel crítico: mientras dura Showstopper, cada activación vislumbra.",
    ],
  },
  EME_MechSkinT: {
    luck: "some",
    run: { characters: DIVA },
    steps: [
      "Elige el aspecto «Virginia» y juega hasta vislumbrar 11 técnicas.",
      "Para ir más rápido, deja que tu vida baje a nivel crítico: mientras dura Showstopper, cada activación vislumbra.",
    ],
  },
  FB_10_Find__Coffin: inStage("stage:hectic-highway", [
    "Avanza por la autopista hasta el ataúd y ábrelo.",
  ]),
  FB_21_SurvivHoming: {
    run: { characters: ["character:stanley"], minMinute: 15 },
  },
  FB_26_DefeatSpecial: inStage(
    "stage:neo-galuga",
    [
      "Desde el minuto 27, ve a la esquina superior derecha de la ciudad y pisa la placa roja: aparece Big Fuzz. Derrótalo.",
    ],
    { minMinute: 27 },
    { pages: ["Big Fuzz"] }
  ),
  FB_29_DefeatBoss: hyperBoss("stage:neo-galuga", "Taka"),
  FB_30_Find__Map: inStage("stage:neo-galuga", [
    "Ve al este y recoge el mapa en mitad del tercer puente.",
  ]),
  FOSC10_BreakSeal1: inStage(
    "stage:lake-foscari",
    ["Lleva Millionaire hasta el cristal verde y rómpelo con ella."],
    {
      characters: ["character:keitha-muort"],
      evolve: ["weapon:millionaire"],
    }
  ),
  FOSC11_BreakSeal2: inStage(
    "stage:abyss-foscari",
    ["Lleva Legionnaire hasta el cristal rojo y rómpelo con ella."],
    {
      characters: ["character:maruto-cuts"],
      evolve: ["weapon:legionnaire"],
    }
  ),
  FOSC12_BreakSeal3: inStage(
    "stage:abyss-foscari",
    [
      "Lleva SpellStrom hasta el cristal azul y rómpelo con ella. El azul solo aparece después de romper el rojo.",
    ],
    {
      characters: ["character:eleanor-uziron"],
      evolve: ["weapon:spellstrom"],
    },
    { needs: [{ _tag: "objective", id: "achievement:FOSC11_BreakSeal2" }] }
  ),
  FOSC20_DefeatBossLake: hyperBoss("stage:lake-foscari", "el avatar de Gaia"),
  FOSC21_DefeatBossAbyss: inStage(
    "stage:abyss-foscari",
    [
      "Busca a Je-Ne-Viv y derrótala. Solo aparece después de romper el cristal azul.",
    ],
    {},
    { needs: [{ _tag: "objective", id: "achievement:FOSC12_BreakSeal3" }] }
  ),
  FOSC22_FindMap_Foscari: inStage("stage:lake-foscari", [
    "Ve al noreste, a la zona escondida y vigilada, y recoge el mapa.",
  ]),
  LEM_DefeatBoss: hyperBoss("stage:ante-chamber", "el corazón carmesí"),
  LEM_FindJokerDisc: disk("el disco de arlequín"),
  MOON14_FindNightSword: inStage(
    "stage:mt-moonspell",
    [
      "Ve al norte del inicio y recoge la espada al final del sendero exterior de la montaña.",
    ],
    {},
    { collects: "weapon:night-sword" }
  ),
  MOON16_DefeatBossRuins: hyperBoss("stage:mt-moonspell", "Orochimario"),
  MOON18_FindMap_Moonspell: inStage("stage:mt-moonspell", [
    "Ve al noreste y recoge el mapa en la casa de la aldea.",
  ]),
  MOON24_FindPearlMagatama: inStage(
    "stage:mt-moonspell",
    ["Recoge la perla magatama del suelo del mapa."],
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
    "Entra en la galería de arte y derrota al doppelganger.",
    [usable("relic:stallion-gate")]
  ),
  TP_Carrie_Custos: {
    collects: "weapon:trinum-custodem",
    needs: [BLACK_DISK],
    run: { evolve: ["weapon:trinum-custodem"] },
  },
  TP_Charlotte_Mirrors: sevenOf(
    "pickup:mirror-of-truth",
    "espejos de la verdad",
    "relic:capra-gate"
  ),
  TP_Dracula_FindCoffin3: castleBoss(
    "character:richter-belmont",
    "Sube hasta la sala del trono, tras el portón del rey, mira la escena y abre el ataúd.",
    [KINGS_GATE]
  ),
  TP_Hector_KarmaCoins: sevenOf(
    "pickup:karma-coin",
    "monedas karma",
    "relic:scorpion-gate"
  ),
  TP_Hyper_Castle: hyperBoss(CASTLE, "Malphas"),
  TP_John_EvoSpells: lines("los cuatro hechizos elementales", [
    "weapon:salamender",
    "weapon:cocytus",
    "weapon:pneuma-tempestas",
    "weapon:gemma-torpor",
  ]),
  TP_Julius_FindCoffin2: inStage(
    CASTLE,
    [
      "Entra en la biblioteca, al noreste del inicio, y ve hasta el final. La grieta roja de la pared oeste da a la sala oculta: abre el ataúd.",
    ],
    {},
    { needs: [usable("relic:scorpion-gate")] }
  ),
  TP_Leon_FindCoffin1: inCastle(
    "Ve al noreste del inicio, hasta el puente levadizo del castillo, y abre el ataúd que hay junto al tirajisú."
  ),
  TP_Maria_unlock: {
    needs: [usable("character:shanoa"), usable("character:juste-belmont")],
    run: {
      characters: ["character:shanoa", "character:juste-belmont"],
      cumulative: { metric: "complete", target: 2 },
      minMinute: 30,
    },
    steps: [
      "Completa cualquier fase con Shanoa y, en otra partida, cualquier fase con Juste Belmont.",
    ],
  },
  TP_Reinhardt_FindCoffin4: inCastle(
    "Baja a la parte inferior del castillo, que abre el disco negro, y abre el ataúd.",
    [BLACK_DISK]
  ),
  TP_Relic_BlackDisk: castleBoss(
    "character:richter-belmont",
    "Sube hasta la sala del trono y derrota a la Muerte: suelta el disco negro.",
    [
      KINGS_GATE,
      { _tag: "objective", id: "achievement:TP_Dracula_FindCoffin3" },
    ]
  ),
  TP_Relic_CastleMap: inCastle(
    "Ve al suroeste del bosque, al oeste de la rosa de piedra, y recoge el mapa."
  ),
  TP_Relic_EbonyCrimsonStone: inCastle(
    "Ve al extremo sureste del castillo y derrota a Legion.",
    [PILE_OF_SECRETS, usable("relic:beast-gate")]
  ),
  TP_Relic_LibrarianCard: inCastle(
    "Baja por el bosque al sur del inicio, gira al este donde gira el camino, cruza la hilera de árboles y derrota al Treant en su glifo.",
    [PILE_OF_SECRETS]
  ),
  TP_Relic_PileOfSecrets: inCastle(
    "Ve al extremo noroeste del castillo y derrota a Beelzebub. Su puerta pide los seis portones.",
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
      "Se concede solo al haber usado los cinco selectores de armas de Castlevania.",
    ],
  }),
  TP_Selector_CoatOfArms: lines("las 16 herramientas para matar vampiros", [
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
  TP_Selector_Diabologue: lines("los 8 glifos hasta el final", [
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
    ["Baja al acueducto y recoge la forja de familiares."],
    {},
    { collects: "weapon:familiar-forge", needs: [BLACK_DISK] }
  ),
  TP_Selector_MorningStar: lines("los 8 látigos mágicos", [
    "weapon:vampire-killer",
    "weapon:crissaegrim-tip",
    "weapon:hydrostormer-tip",
    "weapon:spirit-tornado-tip",
    "weapon:mormegil-tip",
    "weapon:daybreaker-tip",
    "weapon:cross-crasher-tip",
    "weapon:aurablaster-tip",
  ]),
  TP_Selector_SpectralSword: lines("las 8 armas mágicas", [
    "weapon:alucard-swords",
    "weapon:rune-sword",
    "weapon:thunderbolt-spear",
    "weapon:gungnir-souris",
    "weapon:stamazza",
    "weapon:moon-rod",
    "weapon:dark-iron-shield",
    "weapon:sacred-beasts-tower-shield",
  ]),
  TP_Selector_Spellbook: lines("los 8 hechizos", [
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
    "Baja al sótano del edificio central, debajo de la biblioteca y justo encima del portón capra, y derrota a Gergoth.",
    [usable("relic:scorpion-gate")]
  ),
  TP_Sonia_HeartRefresh: sevenOf(
    "pickup:heart-refresh",
    "revitalizadores de corazón",
    "relic:stallion-gate"
  ),
  TP_Sypha_EvoDragonwater: castleBoss(
    "character:grant-danasty",
    "Ve al oeste del castillo, al pasillo a la izquierda del primer portal. Pisa la placa de la calavera y derrota a Gaibon; vuelve a pisarla y derrota a Slogra.",
    [usable("relic:stallion-gate")]
  ),
  TP_Teleport1: inCastle(
    "Cruza el primer pasillo del castillo, derrota al murciélago gigante del final y recoge el portón semental."
  ),
  TP_Teleport2: inCastle(
    "Ve al sureste del laboratorio, derrota al Amo marionetas y recoge el portón escorpión.",
    [usable("relic:stallion-gate")]
  ),
  TP_Teleport3: inCastle(
    "Ve al sureste de la biblioteca, derrota a Paranoia y recoge el portón capra.",
    [usable("relic:scorpion-gate")]
  ),
  TP_Teleport4: inCastle(
    "Sube a lo alto de la torre del reloj, derrota a Abaddon y recoge el portón del rey.",
    [usable("relic:capra-gate")]
  ),
  TP_Teleport5: inCastle(
    "Baja a las alcantarillas, derrota a Menace en el lado derecho y recoge el portón serpiente.",
    [BLACK_DISK]
  ),
  TP_Teleport6: inCastle(
    "Ve al salón de banquetes, derrota a Eligor y recoge el portón bestia.",
    [BLACK_DISK, usable("relic:serpent-gate")]
  ),
  TP_Trevor_Boss1: castleBoss(
    "character:leon-belmont",
    "Entra en el castillo por la puerta principal y derrota a la cabeza de medusa gigante, al final del pasillo."
  ),
  TP_Vincent_Spells: lines(
    "el Fulgur y las burbujas de Keremet",
    ["weapon:tenebris-tonitrus", "weapon:keremet-morbus"],
    [BLACK_DISK]
  ),
  TP_Yoko_Boss4: castleBoss(
    "character:soma-cruz",
    "Sube a lo alto de la torre del reloj y derrota a Abaddon.",
    [usable("relic:capra-gate")]
  ),
};
