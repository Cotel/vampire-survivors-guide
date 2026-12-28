import { Schema } from "effect";
import {
  HttpApi,
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "effect/http-api";

import { ProfileId } from "./Ids.ts";

/** Who is signed in there. */
export const SignedIn = Schema.Struct({ profileId: ProfileId });
export type SignedIn = typeof SignedIn.Type;

/** A device where the player is signed in. It never carries the session's token. */
export const OpenSession = Schema.Struct({
  device: Schema.String,
  id: Schema.String,
  isCurrent: Schema.Boolean,
  openedAt: Schema.String,
});
export type OpenSession = typeof OpenSession.Type;

/** The player's sessions. Signing in is not here: the browser goes to Steam. */
const Sessions = HttpApiGroup.make("sessions").add(
  HttpApiEndpoint.get("current", "/api/session", {
    error: HttpApiError.UnauthorizedNoContent,
    success: SignedIn,
  }),
  HttpApiEndpoint.delete("signOut", "/api/session", {
    success: HttpApiSchema.NoContent,
  }),
  HttpApiEndpoint.get("list", "/api/sessions", {
    error: HttpApiError.UnauthorizedNoContent,
    success: Schema.Array(OpenSession),
  }),
  HttpApiEndpoint.delete("close", "/api/sessions", {
    error: [HttpApiError.NotFoundNoContent, HttpApiError.UnauthorizedNoContent],
    query: { id: Schema.String },
    success: HttpApiSchema.NoContent,
  })
);

/** What the server answers about accounts, and what the app asks it. */
export const Api = HttpApi.make("Account").add(Sessions);
