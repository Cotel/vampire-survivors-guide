import { Array, Option, pipe } from "effect";

import type { Catalog } from "#contracts";

interface Named {
  readonly name: string;
}

export const nameOf = ({ name }: Named): string => name;

export const findEntity = (
  { entities }: Pick<Catalog.Catalog, "entities">,
  id: string
): Option.Option<Catalog.Entity> =>
  Array.findFirst(entities, (entity) => entity.id === id);

export const findObjective = (
  { objectives }: Pick<Catalog.Catalog, "objectives">,
  id: string
): Option.Option<Catalog.Objective> =>
  Array.findFirst(objectives, (objective) => objective.id === id);

/** An entity or a goal. An id the catalog does not know is shown as it is. */
export const nameById = (
  catalog: Pick<Catalog.Catalog, "entities" | "objectives">,
  id: string
): string =>
  pipe(
    findEntity(catalog, id),
    Option.orElse((): Option.Option<Named> => findObjective(catalog, id)),
    Option.match({ onNone: () => id, onSome: nameOf })
  );
