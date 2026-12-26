import type { Catalog } from "#contracts";

import type { Draft } from "../scripts/lib/Draft.ts";

/** Names in the `Unlocks` column that are not the entity's own. */
export const SECRET_UNLOCKS: Readonly<Record<string, Catalog.EntityId>> = {
  "Fake Grant": "character:fake-trio",
  Slogra: "character:slogra-and-gaibon",
};

/** Routes of the secrets, by the code name of the wiki's Secrets table. */
export const SECRETS: Readonly<Record<string, Draft>> = {};
