import type { Catalog } from "#contracts";

import type { Draft } from "../scripts/lib/Draft.ts";
import { usable } from "../scripts/lib/Draft.ts";

/** Shapes that many curated routes share. */

export const YELLOW_SIGN = usable("relic:yellow-sign");
export const BLACK_DISK = usable("relic:black-disk");
export const PILE_OF_SECRETS = usable("relic:pile-of-secrets");
export const SCROLLS = usable("relic:forbidden-scrolls-of-morbane");

export const CASTLE: Catalog.EntityId = "stage:ode-to-castlevania";

/** Something to do in one stage. */
export const inStage = (
  stage: Catalog.EntityId,
  steps: readonly string[],
  run: Catalog.RunSpec = {},
  rest: Omit<Draft, "run" | "steps"> = {}
): Draft => ({ ...rest, run: { ...run, stages: [stage] }, steps });

/** The boss that unlocks the hyper mode of its own stage. */
export const hyperBoss = (stage: Catalog.EntityId, name: string): Draft =>
  inStage(stage, [`Minuto 25: derrota a ${name} en cuanto aparezca.`], {
    minMinute: 25,
  });

/** Granted by itself once other objectives are done. */
export const automatic = (rest: Omit<Draft, "menu">): Draft => ({
  ...rest,
  menu: { action: "other" },
});

export const spell = (word: string): Draft => ({
  menu: { action: "cast-spell", spell: word },
  needs: [SCROLLS],
  steps: [
    `Abre los Pergaminos prohibidos de Morbane en el menú principal y escribe «${word}».`,
  ],
});

export const adventure = (
  name: string,
  needs: readonly Catalog.Requirement[]
): Draft => ({
  menu: { action: "play-adventure" },
  needs,
  steps: [
    `Abre el menú Aventuras y completa «${name}» una vez. Tiene su propio progreso, aparte del de la partida normal.`,
  ],
});
