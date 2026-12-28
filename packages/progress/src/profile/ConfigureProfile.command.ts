import * as Domain from "@alchemy.run/domain";

import * as Ids from "../Ids.ts";
import * as Progress from "../Progress.ts";
import { Session } from "../Session.middleware.ts";
import { NotOwner } from "./NotOwner.rejection.ts";

export class ProfileConfigured extends Domain.Event("ProfileConfigured", {
  setup: Progress.Setup,
}) {}

export class ConfigureProfile extends Domain.Command(
  "ConfigureProfile",
  {
    events: [ProfileConfigured],
    input: { profileId: Ids.ProfileId, setup: Progress.Setup },
    middleware: [Session],
    rejects: [NotOwner],
  },
  { description: "Set the game version and DLC. Keeps every mark." }
) {}
