import type { Catalog } from "#contracts";

/**
 * Totals in the save that add up to an objective, wherever they were earned.
 * The ids come from the enemy and pickup pages of the wiki. Variants that no
 * page says to count are left out: missing one only makes the app believe that
 * more is left. So is `secret:skelenun`: a real save has seven times its
 * target in Scarleton and Skulorosso, and the secret is still pending.
 */
export const COUNTS: Readonly<
  Record<Catalog.ObjectiveId, NonNullable<Catalog.Binding["counts"]>>
> = {
  "achievement:BMN18_Defeat6000Witches": {
    ids: ["BMN_JAMAN_JATO"],
    list: "KillCount",
  },
  // Pinthot & Coldellini and Suspicio count too, but their pages have no id.
  "achievement:CHAL17_Defeat6000Cute": {
    ids: ["CHAL_GHOST", "CHAL_GHOST_EXP"],
    list: "KillCount",
  },
  "achievement:Defeat3000Buers": { ids: ["BUER"], list: "KillCount" },
  "achievement:Defeat3000Hydra": {
    ids: ["XLDRAGON1", "XLDRAGON2", "XLDRAGON1_FLAG", "XLDRAGON2_FLAG"],
    list: "KillCount",
  },
  "achievement:Defeat3000Milk": { ids: ["MILK"], list: "KillCount" },
  "achievement:Defeat3000Skeletons": {
    ids: ["SKELETON", "SKELETON2", "SKELETON3", "SKELETON4"],
    list: "KillCount",
  },
  "achievement:Defeat6000StageKillers": {
    ids: ["STAGEKILLER", "STAGEKILLER2"],
    list: "KillCount",
  },
  "achievement:FOSC18_Defeat6kFairy": { ids: ["FS_CAKE"], list: "KillCount" },
  "achievement:FOSC19_Defeat6kHorror": {
    ids: ["FS_ROTGHOUL"],
    list: "KillCount",
  },
  "achievement:FindManyGoldenFinger": {
    ids: ["GOLDFINGER"],
    list: "PickupCount",
  },
  "achievement:MOON13_Defeat6kWater": { ids: ["MS_KAPPA"], list: "KillCount" },
  "achievement:TP_Charlotte_Mirrors": {
    ids: ["TP_MIRROR_OF_TRUTH"],
    list: "PickupCount",
  },
  "achievement:TP_Hector_KarmaCoins": {
    ids: ["TP_KARMA_COIN"],
    list: "PickupCount",
  },
  "achievement:TP_Sonia_HeartRefresh": {
    ids: ["TP_HEART_REFRESH"],
    list: "PickupCount",
  },
  "secret:Chupacabra": { ids: ["TP_CAVETROLL"], list: "KillCount" },
  "secret:FinalBoss": {
    ids: ["TP_FLEAMAN", "TP_FLEAARMOR", "TP_FLEARIDER"],
    list: "KillCount",
  },
};
