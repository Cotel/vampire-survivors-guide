import { Array } from "effect";
import type { Option } from "effect";

import type { Catalog } from "#contracts";

interface Named {
  readonly name: string;
  readonly nameEs?: string | undefined;
}

export const nameOf = ({ name, nameEs }: Named): string => nameEs ?? name;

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
