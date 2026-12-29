import { Schema } from "effect";
import {
  HttpApi,
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "effect/http-api";

import { Ids } from "#api";

/** Who is signed in there. */
export const SignedIn = Schema.Struct({ profileId: Ids.ProfileId });
export type SignedIn = typeof SignedIn.Type;

/** The player's session. Signing in is not here: the browser goes to Steam. */
const Sessions = HttpApiGroup.make("sessions").add(
  HttpApiEndpoint.get("current", "/api/session", {
    error: HttpApiError.UnauthorizedNoContent,
    success: SignedIn,
  }),
  HttpApiEndpoint.delete("signOut", "/api/session", {
    success: HttpApiSchema.NoContent,
  })
);

/** What the server answers about accounts, and what the app asks it. */
export const Api = HttpApi.make("Account").add(Sessions);
