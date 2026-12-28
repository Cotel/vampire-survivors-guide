import { Option, pipe } from "effect";

import type { Catalog } from "#contracts";
import * as Lookup from "#ui/utils/lookup.ts";
import * as Step from "#ui/utils/step.ts";

/** What to ask about `fact`. A secret is named: nobody could answer otherwise. */
export const textOf = (
  catalog: Pick<Catalog.Catalog, "entities" | "objectives">,
  fact: string
): Option.Option<string> =>
  pipe(
    Step.find(catalog, fact),
    Option.map(
      ({ character }) =>
        `Have you completed any stage with ${Lookup.nameOf(character)}?`
    ),
    Option.orElse(() =>
      Option.map(
        Lookup.findEntity(catalog, fact),
        (entity) => `Do you have ${Lookup.nameOf(entity)} yet?`
      )
    ),
    Option.orElse(() =>
      Option.map(
        Lookup.findObjective(catalog, fact),
        (objective) => `Have you already done “${Lookup.nameOf(objective)}”?`
      )
    )
  );
