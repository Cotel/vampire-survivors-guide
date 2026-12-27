import type { Catalog } from "#contracts";

/** Ids that the wiki gives otherwise or not at all, as a real save has them. */

/** The wiki lists the secret by its reward; the save, by its spell. */
export const SAVED_SECRETS: Readonly<Partial<Record<string, string>>> = {
  PrincessShadow: "RescueFromTheShadows",
};

/**
 * The save numbers arcanas. 0 to 21 are the number in their wiki id. Darkanas
 * go on from there, and only these two have been seen.
 */
export const SAVED_DARKANAS: Readonly<
  Partial<Record<Catalog.EntityId, string>>
> = {
  "darkana:hail-from-the-future": "32",
  "darkana:moonlight-bolero": "28",
};

/**
 * The save adds a suffix to the id of the weapon each one mirrors, and the
 * wiki's Gemini page says which one that is. The other eight have not been seen.
 */
export const SAVED_COUNTERPARTS: Readonly<
  Partial<Record<Catalog.EntityId, string>>
> = {
  "weapon:cygnus": "SILF_COUNTER",
  "weapon:flock-destroyer": "GATTI_COUNTER",
  "weapon:levelineh": "SANTAJAVELINCOUNTER",
  "weapon:party-pooper": "PARTY_COUNTER",
  "weapon:prism-damsel": "FB_PRISMCUTLASS_COUNTER",
  "weapon:red-muscle": "GUNS_COUNTER",
  "weapon:silver-sliver": "SHADOWSERVANT_COUNTER",
  "weapon:silver-tongue": "C1_TONGUE1_COUNTER",
  "weapon:speculo-gale-force": "TP_WIND1_COUNTER",
  "weapon:speculo-raging-fire": "TP_FIRE1_COUNTER",
  "weapon:speculo-rock-riot": "TP_EARTH1_COUNTER",
  "weapon:twice-upon-a-time": "GUNS2_COUNTER",
  "weapon:zhar-ptytsia": "SILF2_COUNTER",
};
