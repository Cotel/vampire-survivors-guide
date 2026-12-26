import * as Domain from "@alchemy.run/domain";
import { Schema } from "effect";

import { Ids } from "#contracts";

/** The signed-in player. `Session` provides it to every command and read. */
export class CurrentActor extends Domain.RequestContext<CurrentActor>()(
  "VampireSurvivorsGuide/CurrentActor",
  Schema.Struct({ profileId: Ids.ProfileId })
) {}
