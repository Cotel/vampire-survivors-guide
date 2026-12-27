import { Schema } from "effect";

/** Shapes of the normalised downloads kept in `data/.cache`. */

export const CACHE_DIR = new URL("../../.cache/", import.meta.url).pathname;
export const DATA_DIR = new URL("../../", import.meta.url).pathname;

export const SteamAchievement = Schema.Struct({
  api_name: Schema.String,
  description: Schema.String,
  name: Schema.String,
});
export type SteamAchievement = typeof SteamAchievement.Type;

export const SteamGroup = Schema.Struct({
  achievements: Schema.Array(SteamAchievement),
  dlcappid: Schema.Int,
  id: Schema.Int,
  name: Schema.String,
});
export type SteamGroup = typeof SteamGroup.Type;
export const SteamFile = Schema.Array(SteamGroup);

export const WikiPage = Schema.Struct({
  revision: Schema.Int,
  text: Schema.String,
  timestamp: Schema.String,
});
export type WikiPage = typeof WikiPage.Type;
export const WikiFile = Schema.Record(Schema.String, WikiPage);
export type WikiFile = typeof WikiFile.Type;

export const SheetCell = Schema.Struct({
  link: Schema.optionalKey(Schema.String),
  text: Schema.String,
});
/** Sheet name, then cell reference (`C12`). */
export const BionessFile = Schema.Record(
  Schema.String,
  Schema.Record(Schema.String, SheetCell)
);
export type BionessFile = typeof BionessFile.Type;

/** Token used in build links, then English name. */
export const TokensFile = Schema.Record(Schema.String, Schema.String);
export type TokensFile = typeof TokensFile.Type;

export const Lock = Schema.Struct({
  bionessUpdatedAt: Schema.String,
  retrievedAt: Schema.String,
  /** Page title, then the pinned revision. */
  wiki: Schema.Record(
    Schema.String,
    Schema.Struct({ revision: Schema.Int, timestamp: Schema.String })
  ),
});
export type Lock = typeof Lock.Type;
