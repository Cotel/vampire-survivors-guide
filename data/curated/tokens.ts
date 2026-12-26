import type { Catalog } from "#contracts";

/** The build planner names passive items after the stat they raise. */
export const STAT_ITEMS: Readonly<Record<string, Catalog.EntityId>> = {
  amount: "passive:duplicator",
  area: "passive:candelabrador",
  cooldown: "passive:empty-tome",
  curse: "passive:skull-omaniac",
  duration: "passive:spellbinder",
  greed: "passive:stone-mask",
  growth: "passive:crown",
  health: "passive:hollow-heart",
  luck: "passive:clover",
  magnet: "passive:attractorb",
  might: "passive:spinach",
  recovery: "passive:pummarola",
  revival: "passive:tirajisu",
  speed: "passive:bracer",
  wings: "passive:wings",
};
