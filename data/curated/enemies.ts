import type { Catalog } from "#contracts";

/** Where to meet the enemies that achievements ask to defeat in bulk. */
export const HAUNTS: Readonly<
  Record<
    string,
    { readonly stages: readonly Catalog.EntityId[]; readonly step: string }
  >
> = {
  "Dragon Shrimps": {
    stages: ["stage:gallo-tower", "stage:boss-rash", "stage:the-bone-zone"],
    step: "Las gambas dragón salen durante casi toda la partida en la Torre de Gallo, y entre los minutos 12 y 19 en la Zona ósea. Los jefes no cuentan.",
  },
  "Jaman Jatos": {
    stages: ["stage:red-moon-manor"],
    step: "Quédate en el hueco del laberinto del noreste, encima de la pummarola más al norte: ahí salen los Jaman Jatos.",
  },
  Kappa: {
    stages: ["stage:mt-moonspell"],
    step: "Los kappa salen en esta fase.",
  },
  "Lion Heads": {
    stages: ["stage:inlaid-library", "stage:boss-rash", "stage:mazerella"],
    step: "En el Archivo antiguo, las cabezas de león salen en los minutos 10, 11, 18, 20 a 23 y 29.",
  },
  "Milk Elementals": {
    stages: ["stage:dairy-plant", "stage:boss-rash", "stage:mazerella"],
    step: "En la Central lechera, los elementales de leche salen en los minutos 1 a 6, 9 y 10.",
  },
  "Rotting Ghouls": {
    stages: ["stage:abyss-foscari"],
    step: "Los necrófagos salen en los minutos 0, 1, 5, 6, 9, 10, 13 y 23.",
  },
  Sammies: {
    stages: ["stage:lake-foscari"],
    step: "Los Sammy salen en los minutos 0, 6 y 7.",
  },
  Skeletons: {
    stages: ["stage:mad-forest", "stage:dairy-plant", "stage:the-bone-zone"],
    step: "Los esqueletos salen casi todos los minutos en la Zona ósea; en el Bosque demente, en los minutos 3, 4, 11 y 12.",
  },
  "Stage Killers": {
    stages: ["stage:cappella-magna"],
    step: "Los Stage Killers salen en los minutos 21 y 26.",
  },
  "suspicious looking enemies": {
    stages: ["stage:polus-replica"],
    step: "Los enemigos sospechosos salen en los minutos 4, 12, 13 y 25.",
  },
};
