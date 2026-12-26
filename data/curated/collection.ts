import type { Catalog } from "#contracts";

import type { Draft } from "../scripts/lib/Draft.ts";
import { done, usable } from "../scripts/lib/Draft.ts";
import { CASTLE, inStage, YELLOW_SIGN } from "./kit.ts";

const GUNS = "stage:neo-galuga";

const anywhere = (step: string, rest: Omit<Draft, "steps"> = {}): Draft => ({
  run: {},
  ...rest,
  steps: [step],
});

const light = (rest: Omit<Draft, "steps"> = {}): Draft =>
  anywhere("Rompe fuentes de luz hasta que lo suelten y recógelo.", {
    luck: "some",
    ...rest,
  });

const castleDrop = (needs: readonly Catalog.Requirement[] = []): Draft =>
  light({ needs, run: { stages: [CASTLE] } });

const gunsDrop = light({ run: { stages: [GUNS] } });

/** Unions of weapons from two DLCs: without both there is no way to get them. */
export const ALSO_PACKS: Readonly<
  Record<Catalog.EntityId, readonly [Catalog.PackId]>
> = {
  "weapon:road-to-heaven": ["moonspell"],
};

/** Entries that no achievement records and that are not equipment. */
export const COLLECTION: Readonly<Record<Catalog.EntityId, Draft>> = {
  "pickup:barrier": gunsDrop,
  "pickup:coin-bag": light(),
  "pickup:experience-gem": anywhere(
    "Derrota a un enemigo y recoge la gema que suelta."
  ),
  "pickup:floor-chicken": light(),
  "pickup:friendship-amulet": anywhere(
    "Juega en cooperativo con otra persona. Desde el nivel 30 puede salir al subir de nivel: elígelo.",
    {
      gaps: ["El catálogo no modela el modo cooperativo, que es obligatorio."],
      luck: "some",
      run: { minLevel: 30 },
    }
  ),
  "pickup:gilded-clover": light({ run: { minLevel: 30 } }),
  "pickup:gold-coin": light(),
  "pickup:gold-finger": inStage("stage:astral-stair", [
    "Recoge cualquiera de los cinco dedos dorados del mapa.",
  ]),
  "pickup:golden-egg": anywhere(
    "Compra un huevo dorado al Mercader por 10.000 monedas.",
    { needs: [YELLOW_SIGN], run: { stages: ["stage:mad-forest"] } }
  ),
  "pickup:grenade": gunsDrop,
  "pickup:heart-refresh": castleDrop([usable("relic:stallion-gate")]),
  "pickup:karma-coin": castleDrop([usable("relic:scorpion-gate")]),
  "pickup:little-clover": light(),
  "pickup:mirror-of-truth": castleDrop([usable("relic:capra-gate")]),
  "pickup:nduja-fritta-tanto": light(),
  "pickup:neutron-bomb": castleDrop([usable("relic:kings-gate")]),
  "pickup:orologion": light(),
  "pickup:rapid-fire": gunsDrop,
  "pickup:rerollo": light(),
  "pickup:rich-coin-bag": light(),
  "pickup:rosary": light(),
  "pickup:sorbetto": anywhere(
    "Congela enemigos hasta que aparezca un sorbete y recógelo.",
    { luck: "some", run: { arcanas: ["arcana:out-of-bounds"] } }
  ),
  "pickup:treasure-chest": anywhere(
    "Derrota a un jefe, abre el cofre que suelta y recógelo."
  ),
  "pickup:vacuum": light(),
  "pickup:wall-chicken": castleDrop(),
  "relic:biggus-discus-map": inStage(
    "stage:biggus-discus",
    ["Compra el mapa en el distrito comercial, junto al inicio de la fase."],
    {},
    { gaps: ["La fuente no da el precio."] }
  ),
  "relic:chaos-jet": inStage(
    "stage:biggus-discus",
    [
      "Ve al sur del Muro de la Avaricia y derrota al dragón murciélago: suelta el azabache del caos.",
    ],
    {},
    { needs: [done("secret:ThorTrestteste")] }
  ),
  "relic:enemahs": inStage(
    "stage:the-lycaeum",
    ["Reúne 180.000 monedas y compra Enemahs a Big Troubler."],
    {},
    { needs: [done("secret:IAmBlocked")] }
  ),
};
