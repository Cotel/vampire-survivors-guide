import { Array, pipe } from "effect";

import type { Catalog } from "#contracts";

/** Recipes whose infobox is empty or that depend on the character. */

const recipe = (
  type: Catalog.Recipe["type"],
  page: string,
  result: Catalog.EntityId,
  base: Catalog.EntityId,
  catalysts: readonly Catalog.EntityId[],
  note?: string
): Catalog.Recipe => ({
  bases: [{ item: base }],
  catalysts: pipe(
    catalysts,
    Array.map((item) => ({
      item,
      maxed: item.startsWith("passive:"),
    }))
  ),
  id: `recipe:${result.slice("weapon:".length)}`,
  result,
  sources: [`wiki:${page}`, "wiki:Evolution"],
  type,
  ...(note !== undefined && { note }),
});

const morph = (
  page: string,
  result: Catalog.EntityId,
  base: Catalog.EntityId,
  relic: Catalog.EntityId,
  character: string
) =>
  recipe(
    "morph",
    page,
    result,
    base,
    [relic],
    `Solo ocurre jugando con ${character}, al llegar al nivel 80.`
  );

export const RECIPES: readonly Catalog.Recipe[] = [
  recipe(
    "gift",
    "Alucard Shield",
    "weapon:alucard-shield",
    "weapon:alucard-swords",
    [],
    "Lleva al menos seis armas evolucionadas, incluidas las Alucard Swords, y seis pasivos al máximo."
  ),
  recipe(
    "evolution",
    "Big Fuzzy Fist",
    "weapon:big-fuzzy-fist",
    "weapon:metal-claw",
    ["passive:weapon-power-up", "passive:hollow-heart"]
  ),
  recipe("evolution", "Prototype A", "weapon:prototype-a", "weapon:long-gun", [
    "passive:weapon-power-up",
  ]),
  recipe("evolution", "Prototype B", "weapon:prototype-b", "weapon:short-gun", [
    "passive:weapon-power-up",
    "passive:bracer",
  ]),
  recipe(
    "evolution",
    "Prototype C",
    "weapon:prototype-c",
    "weapon:spread-shot",
    ["passive:weapon-power-up", "passive:empty-tome"]
  ),
  recipe("evolution", "Time Warp", "weapon:time-warp", "weapon:prism-lass", [
    "passive:weapon-power-up",
    "passive:wings",
  ]),
  recipe(
    "evolution",
    "Rings of Calamity",
    "weapon:rings-of-calamity",
    "weapon:spirit-rings",
    [],
    "Lleva cinco pasivos cualesquiera al nivel máximo."
  ),
  recipe(
    "evolution",
    "Miracle of Multiplication",
    "weapon:miracle-of-multiplication",
    "weapon:penshin-fatcha",
    [],
    "Evoluciona Penshin Fatcha seis o más veces en la misma partida y elígelo en la siguiente."
  ),
  recipe(
    "gift",
    "Super Candybox II Turbo",
    "weapon:super-candybox-ii-turbo",
    "weapon:candybox",
    []
  ),
  morph(
    "Anima of Mortaccio",
    "weapon:anima-of-mortaccio",
    "weapon:bone",
    "relic:chaos-malachite",
    "Mortaccio"
  ),
  morph(
    "Yatta Daikarin",
    "weapon:yatta-daikarin",
    "weapon:cherry-bomb",
    "relic:chaos-rosalia",
    "Yatta Cavallo"
  ),
  morph(
    "Carrozza!",
    "weapon:carrozza",
    "weapon:carrello",
    "relic:chaos-lazulia",
    "Bianca Ramba"
  ),
  morph(
    "Profusione D'Amore",
    "weapon:profusione-damore",
    "weapon:celestial-dusting",
    "relic:chaos-altemanna",
    "O'Sole Meeo"
  ),
  morph(
    "One Disserting Angel",
    "weapon:one-disserting-angel",
    "weapon:vergamena",
    "relic:chaos-jet",
    "Real Trio"
  ),
];
