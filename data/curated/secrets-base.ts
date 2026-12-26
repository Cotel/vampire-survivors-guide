import type { Draft } from "../scripts/lib/Draft.ts";
import { done, usable } from "../scripts/lib/Draft.ts";
import { inStage, spell, YELLOW_SIGN } from "./kit.ts";

/** Base game secrets, by code name. The steps are the solution. */
export const BASE_SECRETS: Readonly<Record<string, Draft>> = {
  BeAGoodBoy: inStage(
    "stage:il-molise",
    [
      "Water the plants with Celestial Dusting until you heal them for 100,000 points in total. This weapon deals no damage to them: it heals them.",
    ],
    {
      characters: ["character:osole-meeo"],
      cumulative: { metric: "heal", subject: "plantas", target: 100_000 },
    }
  ),
  BossRashBoss: inStage(
    "stage:boss-rash",
    [
      "Do not choose more weapons: finish with the starting one.",
      "Minute 15: defeat Gyorunton.",
    ],
    { maxWeapons: 1, minMinute: 15 }
  ),
  BreakSpaceBounds: inStage(
    "stage:space-54",
    [
      "Before minute 11, enter the pillar with a beating Pummarola, just southeast of the start.",
    ],
    {},
    { needs: [usable("character:space-dude")] }
  ),
  BringMeBackThere: inStage("stage:gallo-tower", [
    "Go down about 43 tiles south of the start and defeat Leda.",
  ]),
  CastThiefSpell: spell("x-x1viiq"),
  CheeseAccident: inStage(
    "stage:dairy-plant",
    [
      "Find the cheese, which shows on the map as a Floor Chicken, and pick it up.",
      "Defeat the seven werewolves that appear.",
    ],
    {},
    { needs: [YELLOW_SIGN] }
  ),
  EdgeOfTheWorld: inStage(
    "stage:green-acres",
    [
      "Go southwest, about 10 screens, until golden bats appear.",
      "Defeat 128 golden bats.",
    ],
    { modes: ["hyper", "hurry"] },
    { needs: [YELLOW_SIGN] }
  ),
  GetRingOfRings: inStage(
    "stage:bat-country",
    [
      "Go northeast from the start and pick up the nine gold rings. They are only there if you already took the Apoplexy and the Chaos Malachite in earlier runs.",
    ],
    {},
    {
      needs: [usable("relic:apoplexy"), usable("relic:chaos-malachite")],
    }
  ),
  HearTheThunder: inStage("stage:tiny-bridge", [
    "Go about 20 tiles to the right and defeat Scorej-Oni.",
  ]),
  IAmBlocked: inStage(
    "stage:il-molise",
    [
      "Defeat the Bat Dragon in Il Molise. You need two different ones: the other is in Mad Forest.",
      "Then return to The Lycaeum: Big Troubler now sells Enemahs for 180,000 coins.",
    ],
    {},
    {
      needs: [
        usable("relic:green-eyes-vizard"),
        done("achievement:DefeatBatDragons"),
      ],
    }
  ),
  KillThaReapa: {
    pages: ["The Reaper"],
    run: {
      evolve: ["weapon:infinite-corridor", "weapon:crimson-shroud"],
      minMinute: 30,
    },
    steps: [
      "Minute 30: the Reaper appears. Crimson Shroud caps each hit at 10 damage and Infinite Corridor keeps halving its health. Hold on next to it until it falls.",
    ],
  },
  KissMe: inStage(
    "stage:mad-forest",
    [
      "Pick up the skull and the Pummarola from the floor.",
      "Follow the trail of pies to the left and defeat Boon Marrabbio.",
    ],
    {},
    { needs: [YELLOW_SIGN] }
  ),
  LostInTheMaize: inStage(
    "stage:the-coop",
    ["Go to the far left, to the corn circle, and enter it with Ebony Wings."],
    { items: [{ item: "weapon:ebony-wings", level: 1 }] }
  ),
  MaFaiPianooo: inStage(
    "stage:inlaid-library",
    [
      "Go to the far right, past the Gold Ring, and defeat The Trickster.",
      "Play these keys on the piano, in order: D, A, A sharp, G, C sharp.",
      "Enter the dark area and defeat Avatar Infernas.",
    ],
    { modes: ["inverse"] },
    { needs: [usable("weapon:greatest-jubilee")] }
  ),
  Master16: inStage("stage:moongolow", [
    "Pick up the 16 passive items from the floor and level all of them up to the maximum.",
    "Quit the run from the menu. Dying does not count.",
  ]),
  PrincessShadow: inStage("stage:astral-stair", [
    "Go through 46 doors. The count carries over between runs.",
    "Open the coffin that appears.",
  ]),
  PureHeart: inStage(
    "stage:cappella-magna",
    [
      "Use a character without Golden Eggs.",
      "Carry Peachone and Ebony Wings without uniting them.",
      "Go north, past the Crown and the Tirajisú, eat the Nduja on the balcony and approach Cosmo.",
    ],
    {
      items: [
        { item: "weapon:peachone", level: 1 },
        { item: "weapon:ebony-wings", level: 1 },
      ],
    },
    { needs: [YELLOW_SIGN, usable("character:ziassunta-belpaese")] }
  ),
  SlumsFlowers: inStage("stage:the-bone-zone", [
    "Go north, a little past the Silver Ring, and stay inside the flower circle for 10 seconds.",
  ]),
  SpamSpamSpam: {
    needs: [usable("character:exdash-exiviiq"), usable("character:toastie")],
    run: {},
    steps: [
      'In the main menu, type "spam" and press Enter. You have 30 seconds for the next two steps.',
      'On the character selection screen, type "spam" and press Enter.',
      'On the stage selection screen, type "spam" and press Enter.',
      'Once in the run, after choosing an arcana, type "humbug" and press Enter. Quit the run.',
    ],
  },
  ThorTrestteste: inStage("stage:biggus-discus", [
    "Defeat Sir Tristevere in the Battle Area.",
    "Win Cicova's race, next to the fountain of luck. You have 45 seconds.",
    "Open the coffin.",
  ]),
  UnderTheCoffin: inStage(
    "stage:mad-forest",
    [
      "Open the coffin of the stage again. You must have opened the five coffins of the normal stages first.",
    ],
    {},
    {
      needs: [
        usable("character:pugnala-provola"),
        usable("character:giovanna-grana"),
        usable("character:poppea-pecorina"),
        usable("character:concetta-caciotta"),
        usable("character:ziassunta-belpaese"),
      ],
    }
  ),
  UppercutReaper: inStage(
    "stage:inlaid-library",
    [
      "Go to the far right, past the Gold Ring, and hit The Trickster with something that kills instantly, such as a Rosary. It will not die, but it still counts.",
      "Toastie peeks out at the bottom right for half a second: press the down arrow and Enter at the same time. The S key does not work.",
    ],
    { modes: ["inverse"] },
    {
      luck: "some",
      pages: ["The Trickster"],
      needs: [
        usable("character:exdash-exiviiq"),
        usable("weapon:greatest-jubilee"),
      ],
    }
  ),
  WanderingColossus: inStage("stage:mazerella", [
    "Go directly north and find Colossus number 17.",
    "Bring its health down to 90%, never below 75%, and stop attacking it.",
    "Follow it until it crosses the south edge of the map.",
  ]),
  WestwoodsPreorder: inStage(
    "stage:westwoods",
    ['Collect 49,999 coins and buy "Preorder Me!" from Giocare.'],
    {},
    {
      needs: [usable("relic:masquerade"), usable("character:chula-reh")],
    }
  ),
  WinCarloCart: inStage("stage:carlo-cart", [
    "Go left, against the movement of the stage, to the coffin surrounded by six Tri-Anchors, and open it.",
  ]),
};
