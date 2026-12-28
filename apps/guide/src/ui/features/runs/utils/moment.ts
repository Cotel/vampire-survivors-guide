import { Array, Option } from "effect";

import type { Planner } from "#planner/schema";

/** Goals of a run that are due at the same minute of the game's clock. */
export interface Moment {
  /** Null when nothing says at what minute. */
  readonly minute: number | null;
  readonly goals: readonly Planner.RunGoal[];
}

/** In the order of the run: the planner already sorts its goals. */
export const inRun = ({
  goals,
}: Pick<Planner.Run, "goals">): readonly Moment[] => {
  const minutes = Array.dedupe(Array.map(goals, ({ minute }) => minute));

  return Array.map(minutes, (minute) => ({
    goals: Array.filter(goals, (goal) => goal.minute === minute),
    minute,
  }));
};

export const titleOf = ({ minute }: Moment): string =>
  minute === null ? "Any time" : `Minute ${minute}`;

/** The first moment with something left to do. */
export const isCurrent = (
  moment: Moment,
  {
    achieved,
    moments,
  }: {
    readonly achieved: readonly string[];
    readonly moments: readonly Moment[];
  }
): boolean => {
  const maybeCurrent = Array.findFirst(moments, ({ goals }) =>
    Array.some(goals, ({ id }) => !achieved.includes(id))
  );

  return Option.exists(maybeCurrent, ({ minute }) => minute === moment.minute);
};
