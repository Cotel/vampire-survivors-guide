import type { Catalog } from "#contracts";

import type { Draft } from "../scripts/lib/Draft.ts";
import { BASE_SECRETS } from "./secrets-base.ts";
import { DLC_SECRETS } from "./secrets-dlc.ts";

/** Names in the `Unlocks` column that are not the entity's own. */
export const SECRET_UNLOCKS: Readonly<Record<string, Catalog.EntityId>> = {
  "Fake Grant": "character:fake-trio",
  Slogra: "character:slogra-and-gaibon",
};

/** Routes of the secrets, by the code name of the wiki's Secrets table. */
export const SECRETS: Readonly<Record<string, Draft>> = {
  ...BASE_SECRETS,
  ...DLC_SECRETS,
};
