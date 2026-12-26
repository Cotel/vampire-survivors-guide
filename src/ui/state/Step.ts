import { Array, Option, pipe } from "effect";

import { Catalog } from "#contracts";

import * as Lookup from "./Lookup.ts";

type Known = Pick<Catalog.Catalog, "entities" | "objectives">;

/** One part of a goal that takes a run with each of its characters. */
export interface Step {
  readonly character: Catalog.Entity;
  readonly id: string;
  readonly objective: Catalog.Objective;
}

const charactersOf = ({ run }: Catalog.Objective): readonly string[] =>
  run?.cumulative?.metric === "complete" ? (run.characters ?? []) : [];

export const find = (catalog: Known, id: string): Option.Option<Step> =>
  Array.findFirst(catalog.objectives, (objective) =>
    pipe(
      Array.findFirst(
        charactersOf(objective),
        (character) => Catalog.completedWith(character) === id
      ),
      Option.flatMap((character) => Lookup.findEntity(catalog, character)),
      Option.map((character) => ({ character, id, objective }))
    )
  );

export const textOf = ({ character, objective }: Step): string =>
  `Completa una fase con ${Lookup.nameOf(character)} (paso para «${Lookup.nameOf(objective)}»)`;
