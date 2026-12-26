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
  anywhere("Break light sources until they drop it, then pick it up.", {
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
    "Defeat an enemy and pick up the gem it drops."
  ),
  "pickup:floor-chicken": light(),
  "pickup:friendship-amulet": anywhere(
    "Play in co-op with another person. From level 30 it can show up when you level up: choose it.",
    {
      gaps: ["The catalog does not model co-op mode, which is required."],
      luck: "some",
      run: { minLevel: 30 },
    }
  ),
  "pickup:gilded-clover": light({ run: { minLevel: 30 } }),
  "pickup:gold-coin": light(),
  "pickup:gold-finger": inStage("stage:astral-stair", [
    "Pick up any of the five Gold Fingers on the map.",
  ]),
  "pickup:golden-egg": anywhere(
    "Buy a Golden Egg from the Merchant for 10,000 coins.",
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
    "Freeze enemies until a Sorbetto appears, then pick it up.",
    { luck: "some", run: { arcanas: ["arcana:out-of-bounds"] } }
  ),
  "pickup:treasure-chest": anywhere(
    "Defeat a boss, open the chest it drops and collect it."
  ),
  "pickup:vacuum": light(),
  "pickup:wall-chicken": castleDrop(),
  "relic:biggus-discus-map": inStage(
    "stage:biggus-discus",
    ["Buy the map in the shopping district, next to the start of the stage."],
    {},
    { gaps: ["The source does not give the price."] }
  ),
  "relic:chaos-jet": inStage(
    "stage:biggus-discus",
    [
      "Go south of the Wall of Greed and defeat the Bat Dragon: it drops the Chaos Jet.",
    ],
    {},
    { needs: [done("secret:ThorTrestteste")] }
  ),
  "relic:enemahs": inStage(
    "stage:the-lycaeum",
    ["Collect 180,000 coins and buy Enemahs from Big Troubler."],
    {},
    { needs: [done("secret:IAmBlocked")] }
  ),
};
