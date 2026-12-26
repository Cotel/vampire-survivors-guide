import type { Draft } from "../scripts/lib/Draft.ts";
import { done, usable } from "../scripts/lib/Draft.ts";
import { inStage, spell, YELLOW_SIGN } from "./kit.ts";

/** Base game secrets, by code name. The steps are the solution. */
export const BASE_SECRETS: Readonly<Record<string, Draft>> = {
  BeAGoodBoy: inStage(
    "stage:il-molise",
    [
      "Riega las plantas con Celestial Dusting hasta curarlas 100.000 puntos en total. Este arma no hace daño: las cura.",
    ],
    {
      characters: ["character:osole-meeo"],
      cumulative: { metric: "heal", subject: "plantas", target: 100_000 },
    }
  ),
  BossRashBoss: inStage(
    "stage:boss-rash",
    [
      "No elijas más armas: termina con la inicial.",
      "Minuto 15: derrota a Gyorunton.",
    ],
    { maxWeapons: 1, minMinute: 15 }
  ),
  BreakSpaceBounds: inStage(
    "stage:space-54",
    [
      "Antes del minuto 11, entra en el pilar con una pummarola que late, justo al sureste del inicio.",
    ],
    {},
    { needs: [usable("character:space-dude")] }
  ),
  BringMeBackThere: inStage("stage:gallo-tower", [
    "Baja unas 43 casillas hacia el sur del inicio y derrota a Leda.",
  ]),
  CastThiefSpell: spell("x-x1viiq"),
  CheeseAccident: inStage(
    "stage:dairy-plant",
    [
      "Busca el queso, que en el mapa sale como un pollo en el suelo, y recógelo.",
      "Derrota a los siete hombres lobo que aparecen.",
    ],
    {},
    { needs: [YELLOW_SIGN] }
  ),
  EdgeOfTheWorld: inStage(
    "stage:green-acres",
    [
      "Ve al suroeste, unas 10 pantallas, hasta que aparezcan murciélagos dorados.",
      "Derrota a 128 murciélagos dorados.",
    ],
    { modes: ["hyper", "hurry"] },
    { needs: [YELLOW_SIGN] }
  ),
  GetRingOfRings: inStage(
    "stage:bat-country",
    [
      "Ve al noreste del inicio y recoge los nueve anillos dorados. Solo están si ya cogiste la apoplejía y la malaquita del caos en partidas anteriores.",
    ],
    {},
    {
      needs: [usable("relic:apoplexy"), usable("relic:chaos-malachite")],
    }
  ),
  HearTheThunder: inStage("stage:tiny-bridge", [
    "Avanza unas 20 casillas a la derecha y derrota a Scorej-Oni.",
  ]),
  IAmBlocked: inStage(
    "stage:il-molise",
    [
      "Derrota al dragón murciélago de Il Molise. Hacen falta dos distintos: el otro es el del Bosque demente.",
      "Vuelve después al Lycaeum: Big Troubler ya vende Enemahs por 180.000 monedas.",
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
      "Minuto 30: aparece la Muerte. Crimson Shroud limita cada golpe a 10 de daño e Infinite Corridor le va quitando la mitad de la vida. Aguanta a su lado hasta que caiga.",
    ],
  },
  KissMe: inStage(
    "stage:mad-forest",
    [
      "Recoge del suelo la calavera y la pummarola.",
      "Sigue el rastro de tartas hacia la izquierda y derrota a Boon Marrabbio.",
    ],
    {},
    { needs: [YELLOW_SIGN] }
  ),
  LostInTheMaize: inStage(
    "stage:the-coop",
    [
      "Ve al extremo izquierdo, hasta el círculo de maíz, y entra con Ebony Wings.",
    ],
    { items: [{ item: "weapon:ebony-wings", level: 1 }] }
  ),
  MaFaiPianooo: inStage(
    "stage:inlaid-library",
    [
      "Ve al extremo derecho, más allá del anillo dorado, y derrota a la Trickster.",
      "Toca en el piano estas teclas, en orden: re, la, la sostenido, sol, do sostenido.",
      "Entra en la zona oscura y derrota a Avatar Infernas.",
    ],
    { modes: ["inverse"] },
    { needs: [usable("weapon:greatest-jubilee")] }
  ),
  Master16: inStage("stage:moongolow", [
    "Recoge los 16 pasivos del suelo y súbelos todos al máximo.",
    "Sal de la partida desde el menú. No vale morir.",
  ]),
  PrincessShadow: inStage("stage:astral-stair", [
    "Cruza 46 puertas. La cuenta se guarda entre partidas.",
    "Abre el ataúd que aparece.",
  ]),
  PureHeart: inStage(
    "stage:cappella-magna",
    [
      "Usa un personaje sin huevos dorados.",
      "Lleva Peachone y Ebony Wings sin unirlas.",
      "Ve al norte, más allá de la corona y del tirajisú, cómete la nduja del balcón y acércate a Cosmo.",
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
    "Ve al norte, un poco más allá del anillo plateado, y quédate 10 segundos dentro del círculo de flores.",
  ]),
  SpamSpamSpam: {
    needs: [usable("character:exdash-exiviiq"), usable("character:toastie")],
    run: {},
    steps: [
      "En el menú principal, escribe «spam» y pulsa Intro. Tienes 30 segundos para los dos pasos siguientes.",
      "En la selección de personaje, escribe «spam» y pulsa Intro.",
      "En la selección de fase, escribe «spam» y pulsa Intro.",
      "Ya en la partida, después de elegir arcano, escribe «humbug» y pulsa Intro. Sal de la partida.",
    ],
  },
  ThorTrestteste: inStage("stage:biggus-discus", [
    "Derrota a Sir Tristevere en la arena de combate.",
    "Gana la carrera de Cicova, junto a la fuente de la suerte. Tienes 45 segundos.",
    "Abre el ataúd.",
  ]),
  UnderTheCoffin: inStage(
    "stage:mad-forest",
    [
      "Vuelve a abrir el ataúd de la fase. Antes tienes que haber abierto los cinco de las fases normales.",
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
      "Ve al extremo derecho, más allá del anillo dorado, y golpea a la Trickster con algo que mate al instante, por ejemplo un rosario. No morirá, pero cuenta igual.",
      "Toastie asoma medio segundo abajo a la derecha: pulsa a la vez flecha abajo e Intro. La tecla S no vale.",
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
    "Ve justo al norte y busca al coloso número 17.",
    "Bájale la vida al 90 %, sin pasar del 75 %, y deja de atacarlo.",
    "Síguelo hasta que cruce el borde sur del mapa.",
  ]),
  WestwoodsPreorder: inStage(
    "stage:westwoods",
    ["Reúne 49.999 monedas y compra «Preorder Me!» a Giocare."],
    {},
    {
      needs: [usable("relic:masquerade"), usable("character:chula-reh")],
    }
  ),
  WinCarloCart: inStage("stage:carlo-cart", [
    "Avanza hacia la izquierda, contra el movimiento de la fase, hasta el ataúd rodeado por seis Tri-Anchors, y ábrelo.",
  ]),
};
