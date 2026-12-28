import { Array, Option, pipe } from "effect";

import type { Catalog } from "#catalog";
import type { Planner } from "#planner/schema";

import * as Lookup from "./lookup.ts";
import * as Pending from "./pending.ts";
import * as Step from "./step.ts";

type Known = Pick<Catalog.Catalog, "entities" | "objectives">;

/** A goal as the player sees it, be it an objective or a step towards one. */
export interface GoalCard {
  readonly id: string;
  /** What to do. */
  readonly task: string;
  /** What it gives, or the goal it is part of. */
  readonly name: string;
  readonly steps: readonly string[];
  readonly gaps: readonly string[];
  readonly maybePicture: Option.Option<string>;
  readonly isHidden: boolean;
  /** Just picking something up: its picture and its name say it all. */
  readonly isPickup: boolean;
}

const pictureOf = ({
  collects,
  grants,
  menu,
  reveals,
  run,
}: Catalog.Objective): Option.Option<string> =>
  Array.head(
    Array.filter(
      [
        collects,
        ...grants,
        ...reveals,
        menu?.target,
        ...(run?.evolve ?? []),
        ...(run?.characters ?? []),
        ...(run?.stages ?? []),
      ],
      (id) => id !== undefined && !id.startsWith("feature:")
    )
  ).pipe(Option.flatMap(Option.fromUndefinedOr));

export const fromPending = ({
  isHidden,
  objective,
}: Pending.PendingGoal): GoalCard => ({
  gaps: objective.verification.gaps,
  id: objective.id,
  isHidden,
  isPickup:
    objective.id.startsWith("collection:") &&
    objective.steps.length <= 1 &&
    objective.run?.evolve === undefined &&
    Array.isReadonlyArrayEmpty(objective.verification.gaps),
  maybePicture: pictureOf(objective),
  name: Lookup.nameOf(objective),
  steps: objective.steps,
  task: objective.trigger,
});

const fromStep = ({ character, id, objective }: Step.Step): GoalCard => ({
  gaps: objective.verification.gaps,
  id,
  isHidden: false,
  isPickup: false,
  maybePicture: Option.some(character.id),
  name: `Step towards “${Lookup.nameOf(objective)}”`,
  steps: [],
  task: `Complete a stage with ${Lookup.nameOf(character)}.`,
});

export const find = (
  catalog: Known,
  plan: Pick<Planner.Plan, "run">,
  id: string
): Option.Option<GoalCard> =>
  pipe(
    Option.map(Pending.findPendingGoal(catalog, plan, id), fromPending),
    Option.orElse(() => Option.map(Step.find(catalog, id), fromStep))
  );

export const findAll = (
  catalog: Known,
  plan: Pick<Planner.Plan, "run">,
  ids: readonly string[]
): readonly GoalCard[] =>
  Array.getSomes(Array.map(ids, (id) => find(catalog, plan, id)));
