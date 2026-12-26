import { Schema } from "effect";

/** SteamID64 of the signed-in player: one private profile per account. */
export const ProfileId = Schema.String.check(
  Schema.isPattern(/^\d{17}$/u)
).pipe(Schema.brand("ProfileId"));
export type ProfileId = typeof ProfileId.Type;

/** One started run. The client creates it, so a retry reuses the same id. */
export const RunId = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(64)
).pipe(Schema.brand("RunId"));
export type RunId = typeof RunId.Type;
