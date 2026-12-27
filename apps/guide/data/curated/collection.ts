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

/** Penshin Fatcha turns into each form, so all of them share its slot. */
const tuna = (name: string, evolutions: number): Draft =>
  anywhere(
    `Evolve Penshin Fatcha and always choose the new form: number ${evolutions + 1} is ${name}. Each form evolves at level 6, with no passive item. Unlocked forms carry over between runs.`,
    {
      run: {
        items: [{ item: "weapon:penshin-fatcha", level: 1 }],
        ...(evolutions > 0 && { minMinute: 10 }),
      },
    }
  );

/** Unions of weapons from two DLCs: without both there is no way to get them. */
export const ALSO_PACKS: Readonly<
  Record<Catalog.EntityId, readonly [Catalog.PackId]>
> = {
  "weapon:road-to-heaven": ["moonspell"],
};

/**
 * Already in the Collection of a new profile, so there is nothing to do. The
 * wiki says so, and a real save with a million gems does not list them.
 */
export const STARTING_COLLECTION: ReadonlySet<Catalog.EntityId> = new Set([
  "pickup:experience-gem",
  "pickup:friendship-amulet",
  "pickup:gold-coin",
]);

/** Entries that no achievement records and that are not equipment. */
export const COLLECTION: Readonly<Record<Catalog.EntityId, Draft>> = {
  "pickup:barrier": gunsDrop,
  "pickup:coin-bag": light(),
  "pickup:floor-chicken": light(),
  "pickup:gilded-clover": light({ run: { minLevel: 30 } }),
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
  /**
   * It needs six evolved weapons and six maxed passives in one run. Any six
   * would do: these start unlocked and share no passive.
   */
  "weapon:alucard-shield": {
    run: {
      evolve: [
        "weapon:alucard-shield",
        "weapon:bloody-tear",
        "weapon:holy-wand",
        "weapon:thousand-edge",
        "weapon:death-spiral",
        "weapon:unholy-vespers",
      ],
      items: [{ item: "passive:spinach", level: 5 }],
    },
  },
  "weapon:tonnado": tuna("Tonnado", 1),
  "weapon:tonne": tuna("Tonne", 4),
  "weapon:tonno-subito": tuna("Tonno Subito", 0),
  "weapon:tonnoddeeo": tuna("Tonn'oddeeo", 3),
  "weapon:tonnomoto": tuna("Tonn'omoto", 2),
  "weapon:unsurpassed": tuna("Unsurpassed", 5),
};
