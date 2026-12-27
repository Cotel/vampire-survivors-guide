import { Schema } from "effect";

/** A device where the player is signed in. It never carries the session's token. */
export const OpenSession = Schema.Struct({
  device: Schema.String,
  id: Schema.String,
  isCurrent: Schema.Boolean,
  openedAt: Schema.String,
});
export type OpenSession = typeof OpenSession.Type;
