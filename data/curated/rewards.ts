import type { Catalog } from "#contracts";

/** Rewards that the wiki table describes in prose, by Steam `api_name`. */
export const REWARDS: Readonly<
  Record<
    string,
    {
      readonly grants?: readonly Catalog.EntityId[];
      readonly reveals?: readonly Catalog.EntityId[];
    }
  >
> = {
  BMN01_FindCoffinMalice: { reveals: ["character:malice-bloodmoon"] },
  BMN03_EvolveScarletNeedle: { reveals: ["character:calogero-bloodmoon"] },
  BMN14_GetMiseryToLevel9: { reveals: ["character:nameless-fool"] },
  BMN19_DefeatAllBosses: { reveals: ["character:nameless-saint"] },
  BMN20_BreakStatue: { reveals: ["character:in-kujata"] },
  Defeat100KEnemies: { reveals: ["character:krochi-freetto"] },
  FindAtlas: { grants: ["relic:atlas-gate"] },
  // The relic turns a weapon into another; the weapon is never offered.
  FindChaosAltemanna: { grants: ["relic:chaos-altemanna"] },
  FindChaosLazulia: { grants: ["relic:chaos-lazulia"] },
  FindChaosMalachite: { grants: ["relic:chaos-malachite"] },
  FindChaosRosalia: { grants: ["relic:chaos-rosalia"] },
  FindChickenClock: {
    grants: ["relic:roast-chicken-with-a-clock-in-the-middle"],
  },
  FindForbiddenScroll: { grants: ["relic:forbidden-scrolls-of-morbane"] },
  FindRecycle: { grants: ["relic:wax-fetish"] },
  TP_Dracula_FindCoffin3: { reveals: ["character:vlad-tepes-dracula"] },
  TP_Hyper_Castle: { grants: ["feature:dlc-hyper-ode-to-castlevania"] },
  TP_Relic_EbonyCrimsonStone: { grants: ["relic:ebony-and-crimson-stones"] },
  TP_Selector_CoatOfArms: { grants: ["weapon:coat-of-arms"] },
  TP_Selector_Diabologue: { grants: ["weapon:ebony-diabologue"] },
  TP_Selector_MorningStar: { grants: ["weapon:morning-star"] },
  TP_Selector_SpectralSword: { grants: ["weapon:spectral-sword"] },
  TP_Selector_Spellbook: { grants: ["weapon:belnades-spellbook"] },
};
