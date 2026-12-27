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
      `Granted automatically once you unlock Hyper mode for ${amount === 1 ? "one normal stage" : `${amount} normal stages`}.`,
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
    `Break light sources until they drop ${name}${level === undefined ? "" : `. It only appears from character level ${level}`}. Luck helps.`,
  ],
});

const banishing = (amount: number): Draft => ({
  run: { characters: ["character:queen-sigma"] },
  steps: [
    `On each level up, banish one option until you reach ${amount}. Queen Sigma starts with 108 extra banishes. Passive items count too.`,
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
    "Defeat 1665 enemies during the run.",
    "Enter the last room: the relic is collected by itself.",
  ],
  { cumulative: { metric: "defeat", oneRun: true, target: 1665 } }
);

const randomazzo = inStage("stage:gallo-tower", [
  "Climb the tower to the far north of the map and pick up the Randomazzo.",
]);

export const BASE_ACHIEVEMENTS: Readonly<Record<string, Draft>> = {
  Banish10Items: {
    pages: ["Banish"],
    run: { characters: ["character:divano-thelma"] },
    steps: [
      "On each level up, banish one option until you reach 10. Divano Thelma starts with 10 banishes. Passive items count too.",
      "Another character also works if you first buy all five ranks of the Banish PowerUp: each one gives 2.",
    ],
  },
  Banish20Items: banishing(20),
  Banish40Items: banishing(40),
  Banish80Items: banishing(80),
  BuyGlassMask: inStage("stage:moongolow", [
    "Collect 10,000 coins and buy the Glass Vizard from the Merchant, near the starting point.",
  ]),
  BuyGreenEyesVizard: inStage("stage:the-lycaeum", [
    "Collect 60,000 coins and buy the Green Eyes Vizard from Big Troubler.",
  ]),
  BuySurvarocchi: inStage("stage:the-lycaeum", [
    "Collect 120,000 coins and buy the Survarocchi from Big Troubler.",
  ]),
  CastForbiddenBox: spell("forbiddenbox"),
  CompleteAdv_AGarlicParadise: adventure("A Garlic Paradise", [
    usable("relic:atlas-gate"),
  ]),
  CompleteAdv_ToEndAnIceAge: adventure("To End An Ice Age", [
    usable("relic:atlas-gate"),
  ]),
  CompleteAdv_WorldOfLightAndDark: adventure("World of Light and Dark", [
    usable("relic:atlas-gate"),
  ]),
  CompleteCollection: automatic({
    collectedSet: "first-version",
    steps: [
      "Discover every entry of version 1.0 of the Collection, the ones with a golden border. Super Candybox II Turbo, Victory Sword, Sole Solution, Flames of Misspell and Ashes of Muspell do not count.",
      "If it is not granted right away, start a run and quit it.",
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
      "Go northwest from the start, to the black question mark on the map, and defeat the Bat Dragon.",
    ],
  },
  Dark_01SpaceDude: darkana(
    "character:space-dude",
    [
      "Before you start, limit your weapons to one. Do not pick up any other weapon during the run.",
      "With the arcana active, maxing out Empty Tome is enough to reach -85%. Check it in the pause menu.",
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
      "Kill the chickens with fire: sometimes they turn into roast chicken. The explosions from the arcana work too.",
      "Eat at full health. Every heal that goes 30 points over your maximum gives an upgrade, up to a cap of 357.",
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
      "Break the light sources created by the character's ability and open the 10 chests they drop.",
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
      "Let the character's timed explosions hit large groups. Damage adds up across runs.",
    ],
    {
      cumulative: {
        metric: "damage",
        subject: "timed explosions",
        target: 1_000_000,
      },
    }
  ),
  Dark_08ParaKooleo: darkana(
    "character:para-kooleo",
    [
      "Level Penshin Fatcha up to its maximum and evolve it once with a boss chest.",
      "Then pick up a Vacuum: it turns into a Lavatrix Machina.",
    ],
    { minMinute: 10 }
  ),
  Dark_10Santa: darkana(
    "character:santa-ladonna",
    [
      "With Seraphic Cry, pick up a Rosary: it turns into a Weird Souls Purifier. Rosaries appear from level 8.",
    ],
    { evolve: ["weapon:seraphic-cry"] }
  ),
  Dark_12Shemoon: darkana(
    "character:she-moon-eeta",
    [
      "With Celestial Voulge, pick up an Orologion: it turns into Starry Heavens. Orologions appear from level 4.",
    ],
    { evolve: ["weapon:celestial-voulge"] }
  ),
  Dark_13Chula: darkana(
    "character:chula-reh",
    [
      "Build up Luck during the run and finish it with +999% or more.",
      "Every Rerollo you pick up, and every 30 seconds, rolls a die: 2 to 5 adds that much Luck permanently, and a 6 gives +777% for 30 seconds.",
    ],
    { items: [{ item: "passive:clover", level: 5 }] },
    [
      "Luck comes from a die roll. The sources do not say how long it takes to reach +999%, or give a build that guarantees it.",
    ]
  ),
  Dark_14Amberborne: darkana(
    "character:amberborne",
    [
      "From level 30, break light sources until you pick up a Gilded Clover. With Amimic Apollo at level 3 you are invulnerable while Gold Fever lasts.",
      "Keep picking up gold to stretch the fever to 30 seconds.",
    ],
    { items: [{ item: "passive:amimic-apollo", level: 3 }], minLevel: 30 }
  ),
  Dark_15Challenge: inStage(
    "stage:moongolow",
    [
      "Go right from the start, next to Karoma's Mana, and enter the Haunted Treasury.",
      "Collect 1,000,000 coins inside. You keep your weapons, level and arcanas when you enter.",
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
      "These characters start with no weapon or with hidden weapons, which do not count. Do not choose any weapon when you level up.",
      "Dodge until minute 30. Arcanas and floor items that deal damage are allowed.",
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
      "With the arcana active, every enemy you defeat with retaliatory damage raises Max Health. Carry a weapon that retaliates, such as Victory Sword, and let enemies hit you.",
      "Every time your health drops below 20%, Robbert gains 32 more. Fill it up again to repeat.",
      "Stop when you reach 665 Max Health.",
    ],
    {
      arcanas: ["arcana:divine-bloodline"],
      items: [{ item: "passive:hollow-heart", level: 5 }],
    }
  ),
  Defeat0EnemiesInCoop: inStage(
    "stage:the-coop",
    [
      "Stay in the starting area and wait one minute without defeating any enemy or chicken.",
    ],
    { exclusive: true, minMinute: 1 }
  ),
  DefeatBatDragons: inStage(
    "stage:mad-forest",
    [
      "Go northwest from the start, to the black question mark on the map, and defeat the Bat Dragon.",
    ],
    {},
    { needs: [GREEN_EYES] }
  ),
  DefeatBossChapel: hyperBoss("stage:cappella-magna", "the Trinacria"),
  DefeatBossChapel2: inStage(
    "stage:cappella-magna",
    [
      "Minute 30: The Ender appears instead of the Reaper. Defeat it with a finished, damage-focused build.",
    ],
    { minMinute: 30 },
    { needs: [YELLOW_SIGN] }
  ),
  DefeatBossLibrary: hyperBoss("stage:inlaid-library", "the Hag"),
  DefeatBossMadForest: hyperBoss("stage:mad-forest", "the giant Blue Venus"),
  DefeatBossPlant: hyperBoss("stage:dairy-plant", "the Sword Guardian"),
  DefeatBossTower: hyperBoss("stage:gallo-tower", "the Giant Enemy Crab"),
  Destroy20Candles: {
    run: {
      cumulative: { metric: "destroy", oneRun: true, target: 20 },
      stages: ["stage:mad-forest"],
    },
    steps: ["Break braziers and other light sources on the map."],
  },
  Earn5000CoinsInASingleRun: {
    luck: "some",
    run: {},
    steps: [
      "Collect 5,000 coins in a single run: break light sources and open boss chests.",
    ],
  },
  EvolveAll: automatic({
    collectedSet: "first-evolutions",
    gaps: [
      'The source does not list which evolutions are "standard". The base game ones from version 1.0 are required here.',
    ],
    steps: [
      "Discover every standard evolution and union. They do not need to happen in the same run.",
    ],
  }),
  EvolveBracelet: {
    collects: "weapon:tri-bracelet",
    run: { evolve: ["weapon:tri-bracelet"] },
    steps: [
      "The Bracelet evolves twice: open one boss chest for the Bi-Bracelet and another for the Tri-Bracelet.",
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
      "Level the tuna form you choose up to level 6 and open a boss chest from minute 10. It needs no passive item.",
    ],
  },
  FindAClover: dropped("pickup:little-clover", "a Little Clover", 1),
  FindAmimic: {
    collects: "passive:amimic",
    run: { items: [{ item: "passive:amimic", level: 1 }] },
  },
  FindAnArmaDio: {
    collects: "weapon:arma-dio",
    run: { items: [{ item: "weapon:arma-dio", level: 1 }] },
  },
  FindAnOrologion: dropped("pickup:orologion", "an Orologion", 1, 4),
  FindAntidote: inStage("stage:whiteout", [
    "Go to the south of the map and pick up the Antidote.",
  ]),
  FindAntipyretic: inStage("stage:biggus-discus", [
    "Defeat Sir Tristevere or Chest'Ello in the Battle Area to open the way.",
    "In the room directly north, hit the Wall of Greed until it drops the Antipyretic.",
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
      "Minute 9: go to the center of the large diamond formation and pick up the Apoplexy. It disappears after one minute.",
    ],
    { minMinute: 9 }
  ),
  FindARosary: dropped("pickup:rosary", "a Rosary", 1, 8),
  FindAStoneMask: {
    collects: "passive:stone-mask",
    run: {
      items: [{ item: "passive:stone-mask", level: 1 }],
      stages: ["stage:inlaid-library"],
    },
  },
  FindAtlas: inStage(
    "stage:boss-rash",
    ["From minute 7, pick up the Atlas Gate in the center of the map."],
    { minMinute: 7 },
    { needs: [YELLOW_SIGN] }
  ),
  FindAVacuum: dropped("pickup:vacuum", "a Vacuum", 1),
  FindBraveStory: inStage(
    "stage:space-54",
    [
      "Minute 18: the Brave Story appears north or south of your position. Pick it up.",
    ],
    { minMinute: 18 }
  ),
  FindChaosAltemanna: inStage("stage:tiny-bridge", [
    "Go west and pick up the Chaos Altemanna.",
  ]),
  FindChaosLazulia: inStage("stage:mazerella", [
    "Chase the dancer on the left to the wooden side room, defeat her and pick up the Chaos Lazulia.",
  ]),
  FindChaosMalachite: inStage(
    "stage:bat-country",
    [
      "Minute 18: go to the center of the large diamond formation and pick up the Chaos Malachite. It disappears after one minute.",
    ],
    { minMinute: 18 }
  ),
  FindChaosRosalia: inStage("stage:astral-stair", [
    "Go through the doors to the last room of the top row, in the northeast, and pick up the Chaos Rosalia.",
  ]),
  FindChickenClock: inStage(
    "stage:the-coop",
    [
      "Go east to the end of the map. Minute 15: pick up the roast chicken with the clock.",
    ],
    { minMinute: 15 }
  ),
  FindForbiddenScroll: inStage(
    "stage:the-bone-zone",
    [
      "Go south from the start until you find Sketamari, defeat it and pick up the scrolls.",
    ],
    {},
    { needs: [YELLOW_SIGN] }
  ),
  FindGGospel: inStage(
    "stage:cappella-magna",
    ["Minute 30: defeat The Ender and pick up the Great Gospel it drops."],
    { minMinute: 30 },
    { needs: [YELLOW_SIGN] }
  ),
  FindGouda: inStage("stage:dairy-plant", [
    "Go south from the start, past the Milky Way Map, and pick up the Ars Gouda.",
  ]),
  FindGrimoire: inStage("stage:inlaid-library", [
    "Go west and pick up the Grim Grimoire.",
  ]),
  FindKaromasMana: {
    collects: "passive:karomas-mana",
    run: {
      items: [{ item: "passive:karomas-mana", level: 1 }],
      stages: ["stage:westwoods"],
    },
  },
  FindMagicBanger: inStage("stage:green-acres", [
    "Go northeast from the start and pick up the Magic Banger.",
  ]),
  FindManyGoldenFinger: inStage(
    "stage:astral-stair",
    [
      "Pick up the five Gold Fingers on the map: there is one in each row of rooms. The count carries over between runs.",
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
      "Break light sources throughout the run: Rosaries appear from level 8. The count carries over between runs.",
    ],
  },
  FindMap_AstralStair: inStage("stage:astral-stair", [
    "Go through the doors on the right side and pick up the map in the central room.",
  ]),
  FindMasquerade: inStage(
    "stage:westwoods",
    [
      "Go to the far west and play Giocare's roulette until you win the Masquerade.",
    ],
    {},
    { luck: "some" }
  ),
  FindMilkyWayMap: inStage("stage:dairy-plant", [
    "Go south from the start and pick up the Milky Way Map.",
  ]),
  FindMPShout: inStage("stage:biggus-discus", [
    "Collect 1,000 coins and buy the MP Shout at the northeast shop of the shopping district, next to the start.",
  ]),
  FindRandomazzo: randomazzo,
  FindRandomazzoT06: randomazzo,
  FindRecycle: inStage("stage:mazerella", [
    "Chase the dancer on the right to the wooden side room, defeat her and pick up the Wax Fetish.",
  ]),
  FindSorceressTears: inStage("stage:gallo-tower", [
    "Go down to the far south, defeat the eleven Sword Guardians and pick up the Sorceress' Tears.",
  ]),
  FindTrisection: inStage("stage:astral-stair", [
    "Go through the doors to the last room of the bottom row, in the southeast, and pick up the Trisection.",
  ]),
  FindYellowSign: inStage(
    "stage:moongolow",
    [
      "Wait for the lunar eclipse and, at minute 14, defeat the Trinacria: it takes you to Holy Forbidden.",
      "In Holy Forbidden, follow the path east and pick up the Yellow Sign. The run ends there.",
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
    ["Talk to the figure at the end and defeat The Directer."],
    {},
    {
      needs: [usable("relic:gracias-mirror"), usable("relic:seventh-trumpet")],
    }
  ),
  Have6DifferentWeapons: {
    run: {},
    steps: [
      "On level ups, choose new weapons until you carry six different ones at once.",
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
      "Any group of six different evolved weapons works. This is a combination you can build early.",
    ],
  },
  HitManyEnemiesWithTrain: inStage(
    "stage:laborratory",
    ["Let the train on the map run over enemies. Damage adds up across runs."],
    {
      cumulative: {
        metric: "damage",
        subject: "Laborratory train",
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
    steps: ["Granted automatically once you own the ten standard relics."],
  }),
  ObtainDarkasso: darkasso,
  ObtainGraciasMirror: inStage("stage:eudaimonia-machine", [
    "Go up until you reach the figure and answer that the game is too easy: it gives you the mirror.",
    "If you already have the Seventh Trumpet, first start and finish a run in Endless mode: the stage appears again and gives you the mirror.",
  ]),
  ObtainSeventhTrumpet: inStage("stage:eudaimonia-machine", [
    "Go up until you reach the figure and answer that the game is too hard: it gives you the trumpet.",
    "If you already have Gracia's Mirror, first start and finish a run in Inverse mode: the stage appears again and gives you the trumpet.",
  ]),
  Recover1000HP: {
    run: { cumulative: { metric: "heal", target: 1000 } },
    steps: [
      "Pick up Floor Chickens and use Recovery. The count carries over between runs.",
    ],
  },
  Survive20MinutesWithCurse: inStage(
    "stage:mad-forest",
    [
      "Pick up the skull on the floor, northwest of the start, to raise Curse.",
      "Reach minute 20 with +10% or more and finish the run.",
    ],
    { minMinute: 20 }
  ),
  Unlock2Hypers: hypers(2),
  Unlock3Hypers: hypers(1),
  Unlock3Hypers_Correct: hypers(3),
  Unlock4Hypers: hypers(4),
  Unlock5Hypers: hypers(5),
};
