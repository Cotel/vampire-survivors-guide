import { Array, Option } from "effect";

import type { Catalog } from "#catalog";
import type { Planner } from "#planner/schema";

import * as Lookup from "./lookup.ts";

export interface PendingGoal {
  readonly objective: Catalog.Objective;
  /** A secret the run does not explain: the player chooses when to see it. */
  readonly isHidden: boolean;
}

/** Extras count too: the run already tells how to try them. */
const idsInRun = ({ run }: Pick<Planner.Plan, "run">): readonly string[] =>
  run === null ? [] : Array.map([...run.goals, ...run.extras], ({ id }) => id);

const toPendingGoal = (
  objective: Catalog.Objective,
  plan: Pick<Planner.Plan, "run">
): PendingGoal => ({
  isHidden: objective.spoiler && !idsInRun(plan).includes(objective.id),
  objective,
});

/** Every pending goal with something unconfirmed, in this run or not. */
export const withGaps = (
  catalog: Pick<Catalog.Catalog, "objectives">,
  plan: Pick<Planner.Plan, "blockers" | "menu" | "run">
): readonly PendingGoal[] => {
  const pending = new Set([
    ...idsInRun(plan),
    ...Array.map(plan.menu, ({ goal }) => goal),
    ...Array.map(plan.blockers, ({ goal }) => goal),
  ]);

  return Array.map(
    Array.filter(
      catalog.objectives,
      ({ id, verification }) =>
        pending.has(id) && Array.isReadonlyArrayNonEmpty(verification.gaps)
    ),
    (objective) => toPendingGoal(objective, plan)
  );
};

export const findPendingGoal = (
  catalog: Pick<Catalog.Catalog, "objectives">,
  plan: Pick<Planner.Plan, "run">,
  id: string
): Option.Option<PendingGoal> =>
  Option.map(Lookup.findObjective(catalog, id), (objective) =>
    toPendingGoal(objective, plan)
  );
