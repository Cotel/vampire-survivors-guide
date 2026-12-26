import { Array, pipe } from "effect";

import type { Catalog } from "#contracts";

import type { Draft } from "../scripts/lib/Draft.ts";
import { BASE_ACHIEVEMENTS } from "./achievements-base.ts";
import { DLC_ACHIEVEMENTS } from "./achievements-dlc.ts";
import { BLACK_DISK } from "./kit.ts";

/** Routes that the condition reader cannot derive, by Steam `api_name`. */
export const ACHIEVEMENTS: Readonly<Record<string, Draft>> = {
  ...BASE_ACHIEVEMENTS,
  ...DLC_ACHIEVEMENTS,
};

/** The game hides these until the Black Disk is found, whatever they ask. */
const AFTER_BLACK_DISK = [
  "TP_Lisa_WineGlass",
  "TP_Shaft_Light",
  "TP_Elizabeth_Dark",
  "TP_Mina_Shield",
  "TP_Albus_Confodere",
  "TP_Barlowe_Spite",
  "TP_Isaac_Mace",
  "TP_SaintGermain_Chauve",
  "TP_Julia_Energy",
  "TP_Sara_AlchemyWhip",
  "TP_Rinaldo_Flail",
  "TP_Quincy_PlatinumWhip",
  "TP_Maxim_HolyWhip",
  "TP_Nathan_SonicWhip",
  "TP_Henry_Slash",
  "TP_Cornell_Gun",
  "TP_Weapon_PROJECTILE_6",
  "TP_Weapon_PROJECTILE_8",
  "TP_Weapon_SPELL_6",
  "TP_Weapon_SPELL_7",
  "TP_Weapon_SPELL_8",
  "TP_Weapon_WEAPON_2",
  "TP_Weapon_WEAPON_4",
  "TP_Weapon_WEAPON_6",
  "TP_Weapon_WEAPON_7",
  "TP_Weapon_GLYPH_2",
  "TP_Weapon_GLYPH_3",
  "TP_Weapon_GLYPH_4",
  "TP_Weapon_GLYPH_5",
  "TP_Weapon_GLYPH_6",
  "TP_Weapon_GLYPH_9",
  "TP_Weapon_GLYPH_12",
] as const;

/** Requirements that the condition itself does not mention. */
export const EXTRA_NEEDS: Readonly<
  Record<string, readonly Catalog.Requirement[]>
> = Object.fromEntries(
  pipe(
    AFTER_BLACK_DISK,
    Array.map((name) => [name, [BLACK_DISK]])
  )
);
