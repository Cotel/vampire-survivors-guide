import type { Catalog } from "#contracts";

import type { Draft } from "../scripts/lib/Draft.ts";
import { count, usable } from "../scripts/lib/Draft.ts";
import {
  adventure,
  automatic,
  hyperBoss,
  inStage,
  spell,
  YELLOW_SIGN,
} from "./kit.ts";

const DARKASSO = usable("relic:darkasso");
const GREEN_EYES = usable("relic:green-eyes-vizard");

const hypers = (amount: number): Draft =>
  automatic({
    needs: [count("hyper-stages", amount)],
    steps: [
      `Se concede solo al tener el modo Difícil de ${amount === 1 ? "una fase normal" : `${amount} fases normales`}.`,
    ],
  });

const dropped = (
  pickup: Catalog.EntityId,
  name: string,
  target: number,
  level?: number
): Draft => ({
  collects: pickup,
  luck: "some",
  run: { cumulative: { metric: "find", subject: pickup, target } },
  steps: [
    `Rompe fuentes de luz hasta que suelten ${name}${level === undefined ? "" : `. Solo sale desde el nivel ${level} del personaje`}. La suerte ayuda.`,
  ],
});

const banishing = (amount: number): Draft => ({
  run: { characters: ["character:queen-sigma"] },
  steps: [
    `En cada subida de nivel, elimina una opción hasta sumar ${amount}. Queen Sigma empieza con 108 eliminaciones de más. Los pasivos también cuentan.`,
  ],
});

/** Start with no weapon, or only with hidden ones. */
const UNARMED: readonly Catalog.EntityId[] = [
  "character:cosmo-pavone",
  "character:torino",
  "character:scorej-oni",
  "character:megalo-impostor-rina",
  "character:simondo-belmont",
  "character:ferryman",
  "character:carmilla",
  "character:fleaman",
  "character:malphas",
  "character:stone-skull",
  "character:astarte",
  "character:lolo-hiss-meow-and-purr",
  "character:kina",
  "character:imakoo",
  "character:megalo-menya-moonspell",
];

/** Darkanas ask for the relic that brings them. */
const darkana = (
  who: Catalog.EntityId,
  steps: readonly string[],
  run: Catalog.RunSpec = {},
  gaps: readonly string[] = []
): Draft => ({
  gaps,
  needs: [DARKASSO],
  run: { ...run, characters: [who] },
  steps,
});

const darkasso = inStage(
  "stage:room-1665",
  [
    "Derrota a 1665 enemigos en la partida.",
    "Entra en la última habitación: la reliquia se recoge sola.",
  ],
  { cumulative: { metric: "defeat", oneRun: true, target: 1665 } }
);

const randomazzo = inStage("stage:gallo-tower", [
  "Sube por la torre hasta el extremo norte del mapa y recoge el Azarmazzo.",
]);

export const BASE_ACHIEVEMENTS: Readonly<Record<string, Draft>> = {
  Banish10Items: {
    pages: ["Banish"],
    run: { characters: ["character:divano-thelma"] },
    steps: [
      "En cada subida de nivel, elimina una opción hasta sumar 10. Divano Thelma empieza con 10 eliminaciones. Los pasivos también cuentan.",
      "Con otro personaje también vale si compras antes los cinco rangos del PowerUp de eliminaciones: dan 2 cada uno.",
    ],
  },
  Banish20Items: banishing(20),
  Banish40Items: banishing(40),
  Banish80Items: banishing(80),
  BuyGlassMask: inStage("stage:moongolow", [
    "Reúne 10.000 monedas y compra la máscara de cristal al Mercader, cerca del punto de inicio.",
  ]),
  BuyGreenEyesVizard: inStage("stage:the-lycaeum", [
    "Reúne 60.000 monedas y compra la máscara de ojos verdes a Big Troubler.",
  ]),
  BuySurvarocchi: inStage("stage:the-lycaeum", [
    "Reúne 120.000 monedas y compra el supervitarot a Big Troubler.",
  ]),
  CastForbiddenBox: spell("forbiddenbox"),
  CompleteAdv_AGarlicParadise: adventure("Un paraíso de ajos", [
    usable("relic:atlas-gate"),
  ]),
  CompleteAdv_ToEndAnIceAge: adventure("Acabar una Edad de Hielo", [
    usable("relic:atlas-gate"),
  ]),
  CompleteAdv_WorldOfLightAndDark: adventure("Mundo de luz y oscuridad", [
    usable("relic:atlas-gate"),
  ]),
  CompleteCollection: automatic({
    collectedSet: "first-version",
    steps: [
      "Descubre todas las entradas de la versión 1.0 de la Colección, las del borde dorado. No cuentan Super Candybox II Turbo, Victory Sword, Sole Solution, Flames of Misspell ni Ashes of Muspell.",
      "Si no se concede al momento, empieza una partida y sal.",
    ],
  }),
  Dark_00Troubler: {
    needs: [DARKASSO, GREEN_EYES],
    run: {
      arcanas: ["arcana:game-killer"],
      characters: ["character:big-troubler"],
      stages: ["stage:mad-forest"],
    },
    steps: [
      "Ve al noroeste del inicio, a la interrogación negra del mapa, y derrota al dragón murciélago.",
    ],
  },
  Dark_01SpaceDude: darkana(
    "character:space-dude",
    [
      "Antes de empezar, limita las armas a una. No cojas ninguna más en toda la partida.",
      "Con el arcano activo, basta con subir el Tomo vacío al máximo para llegar al -85 %. Compruébalo en el menú de pausa.",
    ],
    {
      arcanas: ["arcana:silent-old-sanctuary"],
      items: [{ item: "passive:empty-tome", level: 5 }],
      maxWeapons: 1,
    }
  ),
  Dark_03Gazebo: darkana(
    "character:gazebo",
    [
      "Mata a las gallinas con fuego: a veces se convierten en pollo asado. Las explosiones del arcano también valen.",
      "Come con la vida llena. Cada cura que pase en 30 puntos de tu máximo da una mejora, y el tope llega a las 357.",
    ],
    {
      arcanas: ["arcana:heart-of-fire"],
      items: [{ item: "weapon:fire-wand", level: 1 }],
      stages: ["stage:the-coop"],
    }
  ),
  Dark_05Appunta: darkana(
    "character:ziappunta-belpaese",
    [
      "Rompe las fuentes de luz que crea su habilidad y abre los 10 cofres que suelten.",
    ],
    {
      cumulative: {
        metric: "find",
        oneRun: true,
        subject: "pickup:treasure-chest",
        target: 10,
      },
    }
  ),
  Dark_06Darkasso: darkasso,
  Dark_07Cannone: darkana(
    "character:cannone-ladonna",
    [
      "Deja que sus explosiones temporizadas golpeen a los grupos grandes. El daño se suma entre partidas.",
    ],
    {
      cumulative: {
        metric: "damage",
        subject: "explosiones temporizadas",
        target: 1_000_000,
      },
    }
  ),
  Dark_08ParaKooleo: darkana(
    "character:para-kooleo",
    [
      "Sube Penshin Fatcha al nivel máximo y hazla evolucionar una vez con un cofre de jefe.",
      "Recoge después un aspiragemas: se convierte en Lavatrix Machina.",
    ],
    { minMinute: 10 }
  ),
  Dark_10Santa: darkana(
    "character:santa-ladonna",
    [
      "Con Seraphic Cry, recoge un rosario: se convierte en un purificador de almas. Los rosarios salen desde el nivel 8.",
    ],
    { evolve: ["weapon:seraphic-cry"] }
  ),
  Dark_12Shemoon: darkana(
    "character:she-moon-eeta",
    [
      "Con Celestial Voulge, recoge un reloj mágico: se convierte en un cielo estrellado. Los relojes salen desde el nivel 4.",
    ],
    { evolve: ["weapon:celestial-voulge"] }
  ),
  Dark_13Chula: darkana(
    "character:chula-reh",
    [
      "Acumula suerte durante la partida y termínala con +999 % o más.",
      "Cada Rerollo que recoge, y cada 30 segundos, tira un dado: del 2 al 5 suma esa suerte para siempre, y un 6 da +777 % durante 30 segundos.",
    ],
    { items: [{ item: "passive:clover", level: 5 }] },
    [
      "La suerte sale de un dado. Las fuentes no dicen cuánto se tarda en llegar a +999 % ni una combinación que lo asegure.",
    ]
  ),
  Dark_14Amberborne: darkana(
    "character:amberborne",
    [
      "Desde el nivel 30, rompe fuentes de luz hasta recoger un trébol dorado. Con Amimic Apollo al nivel 3 eres invulnerable mientras dura la fiebre del oro.",
      "Sigue recogiendo oro para alargar la fiebre hasta los 30 segundos.",
    ],
    { items: [{ item: "passive:amimic-apollo", level: 3 }], minLevel: 30 }
  ),
  Dark_15Challenge: inStage(
    "stage:moongolow",
    [
      "Ve a la derecha del inicio, junto al maná de Karoma, y entra en la Tesorería embrujada.",
      "Recoge 1.000.000 de monedas dentro. Conservas armas, nivel y arcanos al entrar.",
    ],
    { modes: ["inverse"] },
    {
      needs: [
        DARKASSO,
        usable("relic:chaos-malachite"),
        usable("relic:chaos-rosalia"),
        usable("relic:chaos-lazulia"),
        usable("relic:chaos-altemanna"),
      ],
    }
  ),
  Dark_18Challenge: inStage(
    "stage:green-acres",
    [
      "Estos personajes empiezan sin arma o con armas ocultas, que no cuentan. No elijas ningún arma al subir de nivel.",
      "Esquiva hasta el minuto 30. Los arcanos y los objetos del suelo que hacen daño sí valen.",
    ],
    {
      characters: UNARMED,
      exclusive: true,
      maxWeapons: 0,
      minMinute: 30,
      modes: ["inverse"],
    },
    {
      needs: [DARKASSO],
    }
  ),
  Dark_19Challenge: inStage(
    "stage:boss-rash",
    [],
    {
      minMinute: 15,
      modes: ["inverse", "random-events", "random-level-ups"],
    },
    { needs: [DARKASSO] }
  ),
  Dark_21Robert: darkana(
    "character:bat-robbert",
    [
      "Con el arcano activo, cada enemigo que derrotas con daño de represalia sube la salud máxima. Lleva un arma de represalia, por ejemplo Victory Sword, y deja que te golpeen.",
      "Cada vez que tu vida baja del 20 %, Robbert suma 32 más. Vuelve a llenarla para repetirlo.",
      "Para al llegar a 665 de salud máxima.",
    ],
    {
      arcanas: ["arcana:divine-bloodline"],
      items: [{ item: "passive:hollow-heart", level: 5 }],
    }
  ),
  Defeat0EnemiesInCoop: inStage(
    "stage:the-coop",
    [
      "Quédate en la zona de inicio y espera un minuto sin derrotar a ningún enemigo ni a las gallinas.",
    ],
    { exclusive: true, minMinute: 1 }
  ),
  DefeatBatDragons: inStage(
    "stage:mad-forest",
    [
      "Ve al noroeste del inicio, a la interrogación negra del mapa, y derrota al dragón murciélago.",
    ],
    {},
    { needs: [GREEN_EYES] }
  ),
  DefeatBossChapel: hyperBoss("stage:cappella-magna", "la trinacria"),
  DefeatBossChapel2: inStage(
    "stage:cappella-magna",
    [
      "Minuto 30: en lugar de la Muerte aparece The Ender. Derrótalo con la partida ya montada para daño.",
    ],
    { minMinute: 30 },
    { needs: [YELLOW_SIGN] }
  ),
  DefeatBossLibrary: hyperBoss("stage:inlaid-library", "la bruja"),
  DefeatBossMadForest: hyperBoss("stage:mad-forest", "la venus azul gigante"),
  DefeatBossPlant: hyperBoss("stage:dairy-plant", "el guardián espadachín"),
  DefeatBossTower: hyperBoss("stage:gallo-tower", "el cangrejo gigante"),
  Destroy20Candles: {
    run: {
      cumulative: { metric: "destroy", oneRun: true, target: 20 },
      stages: ["stage:mad-forest"],
    },
    steps: ["Rompe braseros y otras fuentes de luz del mapa."],
  },
  Earn5000CoinsInASingleRun: {
    luck: "some",
    run: {},
    steps: [
      "Reúne 5000 monedas en la misma partida: rompe fuentes de luz y abre los cofres de los jefes.",
    ],
  },
  EvolveAll: automatic({
    collectedSet: "first-evolutions",
    gaps: [
      "La fuente no lista qué evoluciones son «normales». Se piden las del juego base de la versión 1.0.",
    ],
    steps: [
      "Descubre todas las evoluciones y fusiones normales. No hace falta que sea en la misma partida.",
    ],
  }),
  EvolveBracelet: {
    collects: "weapon:tri-bracelet",
    run: { evolve: ["weapon:tri-bracelet"] },
    steps: [
      "El brazalete evoluciona dos veces: abre un cofre de jefe para el doble y otro más para el triple.",
    ],
  },
  EvolveGuns: {
    collects: "weapon:phieraggi",
    run: { evolve: ["weapon:phieraggi"] },
  },
  EvolvePenshin: {
    collects: "weapon:penshin-fatcha",
    run: {
      items: [{ item: "weapon:penshin-fatcha", level: 1 }],
      minMinute: 10,
    },
    steps: [
      "Sube la forma de atún que elijas al nivel 6 y abre un cofre de jefe desde el minuto 10. No necesita pasivo.",
    ],
  },
  FindAClover: dropped("pickup:little-clover", "un trébol pequeño", 1),
  FindAmimic: {
    collects: "passive:amimic",
    run: { items: [{ item: "passive:amimic", level: 1 }] },
  },
  FindAnArmaDio: {
    collects: "weapon:arma-dio",
    run: { items: [{ item: "weapon:arma-dio", level: 1 }] },
  },
  FindAnOrologion: dropped("pickup:orologion", "un reloj mágico", 1, 4),
  FindAntidote: inStage("stage:whiteout", [
    "Ve al sur del mapa y recoge el antídoto.",
  ]),
  FindAntipyretic: inStage("stage:biggus-discus", [
    "Derrota a Sir Tristevere o a Chest'Ello en la arena de combate para abrir el paso.",
    "En la sala justo al norte, golpea el Muro de la Avaricia hasta que suelte el antipirético.",
  ]),
  FindAParmAegis: {
    collects: "passive:parm-aegis",
    run: {
      items: [{ item: "passive:parm-aegis", level: 1 }],
      minMinute: 1,
      stages: ["stage:the-coop"],
    },
  },
  FindApoplexy: inStage(
    "stage:bat-country",
    [
      "Minuto 9: ve al centro del rombo grande y recoge la apoplejía. Desaparece al minuto.",
    ],
    { minMinute: 9 }
  ),
  FindARosary: dropped("pickup:rosary", "un rosario", 1, 8),
  FindAStoneMask: {
    collects: "passive:stone-mask",
    run: {
      items: [{ item: "passive:stone-mask", level: 1 }],
      stages: ["stage:inlaid-library"],
    },
  },
  FindAtlas: inStage(
    "stage:boss-rash",
    ["Desde el minuto 7, recoge el Portal Atlas en el centro del mapa."],
    { minMinute: 7 },
    { needs: [YELLOW_SIGN] }
  ),
  FindAVacuum: dropped("pickup:vacuum", "un aspiragemas", 1),
  FindBraveStory: inStage(
    "stage:space-54",
    [
      "Minuto 18: la historia de valentía aparece al norte o al sur de tu posición. Recógela.",
    ],
    { minMinute: 18 }
  ),
  FindChaosAltemanna: inStage("stage:tiny-bridge", [
    "Ve hacia el oeste y recoge la altemanna del caos.",
  ]),
  FindChaosLazulia: inStage("stage:mazerella", [
    "Persigue a la bailarina de la izquierda hasta la sala de madera lateral, derrótala y recoge la lazulita del caos.",
  ]),
  FindChaosMalachite: inStage(
    "stage:bat-country",
    [
      "Minuto 18: ve al centro del rombo grande y recoge la malaquita del caos. Desaparece al minuto.",
    ],
    { minMinute: 18 }
  ),
  FindChaosRosalia: inStage("stage:astral-stair", [
    "Avanza por las puertas hasta la última sala de la fila superior, al noreste, y recoge la rosalita del caos.",
  ]),
  FindChickenClock: inStage(
    "stage:the-coop",
    [
      "Avanza hacia el este hasta el final del mapa. Minuto 15: recoge el pollo con el reloj.",
    ],
    { minMinute: 15 }
  ),
  FindForbiddenScroll: inStage(
    "stage:the-bone-zone",
    [
      "Ve al sur del inicio hasta encontrar a Sketamari, derrótalo y recoge los pergaminos.",
    ],
    {},
    { needs: [YELLOW_SIGN] }
  ),
  FindGGospel: inStage(
    "stage:cappella-magna",
    ["Minuto 30: derrota a The Ender y recoge el Gran Evangelio que suelta."],
    { minMinute: 30 },
    { needs: [YELLOW_SIGN] }
  ),
  FindGouda: inStage("stage:dairy-plant", [
    "Ve hacia el sur del inicio, más allá del mapa de la Vía Láctea, y recoge el Ars Gouda.",
  ]),
  FindGrimoire: inStage("stage:inlaid-library", [
    "Avanza hacia el oeste y recoge el grimorio mortuorio.",
  ]),
  FindKaromasMana: {
    collects: "passive:karomas-mana",
    run: {
      items: [{ item: "passive:karomas-mana", level: 1 }],
      stages: ["stage:westwoods"],
    },
  },
  FindMagicBanger: inStage("stage:green-acres", [
    "Ve al noreste del inicio y recoge el tocadiscos mágico.",
  ]),
  FindManyGoldenFinger: inStage(
    "stage:astral-stair",
    [
      "Recoge los cinco dedos dorados del mapa: hay uno en cada fila de salas. La cuenta se guarda entre partidas.",
    ],
    {
      cumulative: { metric: "find", subject: "pickup:gold-finger", target: 5 },
    },
    { collects: "pickup:gold-finger" }
  ),
  FindManyRosaries: {
    luck: "some",
    run: {
      cumulative: { metric: "find", subject: "pickup:rosary", target: 33 },
    },
    steps: [
      "Rompe fuentes de luz durante toda la partida: los rosarios salen desde el nivel 8. La cuenta se guarda entre partidas.",
    ],
  },
  FindMap_AstralStair: inStage("stage:astral-stair", [
    "Avanza por las puertas del lado derecho y recoge el mapa en la sala central.",
  ]),
  FindMasquerade: inStage(
    "stage:westwoods",
    [
      "Ve al extremo oeste y juega a la ruleta de Giocare hasta ganar la mascarada.",
    ],
    {},
    { luck: "some" }
  ),
  FindMilkyWayMap: inStage("stage:dairy-plant", [
    "Ve hacia el sur del inicio y recoge el mapa de la Vía Láctea.",
  ]),
  FindMPShout: inStage("stage:biggus-discus", [
    "Reúne 1000 monedas y compra el grito MP en la tienda del noreste del distrito comercial, junto al inicio.",
  ]),
  FindRandomazzo: randomazzo,
  FindRandomazzoT06: randomazzo,
  FindRecycle: inStage("stage:mazerella", [
    "Persigue a la bailarina de la derecha hasta la sala de madera lateral, derrótala y recoge el fetiche de cera.",
  ]),
  FindSorceressTears: inStage("stage:gallo-tower", [
    "Baja hasta el extremo sur, derrota a los once guardianes espadachines y recoge las lágrimas de hechicera.",
  ]),
  FindTrisection: inStage("stage:astral-stair", [
    "Avanza por las puertas hasta la última sala de la fila inferior, al sureste, y recoge la trisección.",
  ]),
  FindYellowSign: inStage(
    "stage:moongolow",
    [
      "Espera al eclipse lunar y, en el minuto 14, derrota a la trinacria: te lleva a Holy Forbidden.",
      "En Holy Forbidden, sigue el camino del este y recoge el signo amarillo. La partida termina ahí.",
    ],
    {
      characters: [
        "character:antonio-belpaese",
        "character:imelda-belpaese",
        "character:pasqualina-belpaese",
        "character:gennaro-belpaese",
        "character:arca-ladonna",
        "character:porta-ladonna",
        "character:lama-ladonna",
        "character:poe-ratcho",
        "character:suor-clerici",
        "character:dommario",
        "character:krochi-freetto",
        "character:christine-davain",
        "character:pugnala-provola",
        "character:giovanna-grana",
        "character:poppea-pecorina",
        "character:concetta-caciotta",
        "character:mortaccio",
        "character:yatta-cavallo",
        "character:bianca-ramba",
        "character:osole-meeo",
      ],
      minMinute: 14,
    }
  ),
  GalloDivano: {
    run: {
      characters: [
        "character:iguana-gallo-valletto",
        "character:divano-thelma",
      ],
      minMinute: 30,
    },
  },
  GreatestJubilee: inStage(
    "stage:eudaimonia-machine",
    ["Habla con la figura del final y derrota a The Directer."],
    {},
    {
      needs: [usable("relic:gracias-mirror"), usable("relic:seventh-trumpet")],
    }
  ),
  Have6DifferentWeapons: {
    run: {},
    steps: [
      "En las subidas de nivel, elige armas nuevas hasta llevar seis distintas a la vez.",
    ],
  },
  Have6Evolutions: {
    run: {
      evolve: [
        "weapon:bloody-tear",
        "weapon:holy-wand",
        "weapon:thousand-edge",
        "weapon:death-spiral",
        "weapon:unholy-vespers",
        "weapon:la-borra",
      ],
    },
    steps: [
      "Vale cualquier grupo de seis armas evolucionadas distintas. Esta es una combinación que se puede montar pronto.",
    ],
  },
  HitManyEnemiesWithTrain: inStage(
    "stage:laborratory",
    [
      "Deja que el tren del mapa atropelle a los enemigos. El daño se suma entre partidas.",
    ],
    {
      cumulative: {
        metric: "damage",
        subject: "tren del Laboratorio sacro",
        target: 25_120,
      },
    }
  ),
  ObtainAllRelics: automatic({
    needs: [
      usable("relic:grim-grimoire"),
      usable("relic:ars-gouda"),
      usable("relic:milky-way-map"),
      usable("relic:magic-banger"),
      usable("relic:sorceress-tears"),
      usable("relic:glass-vizard"),
      usable("relic:mindbender"),
      usable("relic:forbidden-scrolls-of-morbane"),
      usable("relic:great-gospel"),
      YELLOW_SIGN,
    ],
    steps: ["Se concede solo al reunir las diez reliquias normales."],
  }),
  ObtainDarkasso: darkasso,
  ObtainGraciasMirror: inStage("stage:eudaimonia-machine", [
    "Avanza hacia arriba hasta la figura y responde que el juego es demasiado fácil: te da el espejo.",
    "Si ya tienes la séptima trompeta, empieza y termina antes una partida en modo Infinito: la fase vuelve a aparecer y te da el espejo.",
  ]),
  ObtainSeventhTrumpet: inStage("stage:eudaimonia-machine", [
    "Avanza hacia arriba hasta la figura y responde que el juego es demasiado difícil: te da la trompeta.",
    "Si ya tienes el espejo de Gracia, empieza y termina antes una partida en modo Reflejo: la fase vuelve a aparecer y te da la trompeta.",
  ]),
  Recover1000HP: {
    run: { cumulative: { metric: "heal", target: 1000 } },
    steps: [
      "Recoge pollos y usa la recuperación. La cuenta se guarda entre partidas.",
    ],
  },
  Survive20MinutesWithCurse: inStage(
    "stage:mad-forest",
    [
      "Recoge la calavera del suelo, al noroeste del inicio, para subir la maldición.",
      "Llega al minuto 20 con +10 % o más y termina la partida.",
    ],
    { minMinute: 20 }
  ),
  Unlock2Hypers: hypers(2),
  Unlock3Hypers: hypers(1),
  Unlock3Hypers_Correct: hypers(3),
  Unlock4Hypers: hypers(4),
  Unlock5Hypers: hypers(5),
};
