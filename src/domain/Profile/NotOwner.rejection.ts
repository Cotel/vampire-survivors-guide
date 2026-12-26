import * as Domain from "@alchemy.run/domain";
import { Effect } from "effect";

import type { Ids } from "#contracts";

import { CurrentActor } from "../CurrentActor.context.ts";

/** The profile belongs to another player. */
export class NotOwner extends Domain.Rejection("NotOwner") {}

export const mustOwn = Effect.fn("Profile.mustOwn")(function* (
  profileId: Ids.ProfileId
) {
  const actor = yield* CurrentActor;

  return actor.profileId === profileId ? actor : yield* new NotOwner();
});
