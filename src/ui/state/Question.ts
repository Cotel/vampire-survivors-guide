import { Option, pipe } from "effect";

import type { Catalog } from "#contracts";

import * as Lookup from "./Lookup.ts";
import * as Step from "./Step.ts";

/** What to ask about `fact`. A secret is named: nobody could answer otherwise. */
export const textOf = (
  catalog: Pick<Catalog.Catalog, "entities" | "objectives">,
  fact: string
): Option.Option<string> =>
  pipe(
    Step.find(catalog, fact),
    Option.map(
      ({ character }) =>
        `¿Has completado ya alguna fase con ${Lookup.nameOf(character)}?`
    ),
    Option.orElse(() =>
      Option.map(
        Lookup.findEntity(catalog, fact),
        (entity) => `¿Tienes ya ${Lookup.nameOf(entity)}?`
      )
    ),
    Option.orElse(() =>
      Option.map(
        Lookup.findObjective(catalog, fact),
        (objective) => `¿Has conseguido ya «${Lookup.nameOf(objective)}»?`
      )
    )
  );
