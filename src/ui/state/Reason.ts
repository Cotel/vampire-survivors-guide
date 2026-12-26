import { Array } from "effect";

import type { Planner } from "#contracts";

/** `count(1, "goal")` is "1 goal"; `count(2, "goal")` is "2 goals". */
export const count = (
  amount: number,
  noun: string,
  plural = `${noun}s`
): string => `${amount.toLocaleString("en")} ${amount === 1 ? noun : plural}`;

const alternativeText = ({ kind, run }: Planner.Alternative): string =>
  kind === "shorter"
    ? `The shorter run gets ${run.goals.length} by minute ${run.exitMinute}.`
    : `Another run gets ${run.goals.length}, but unlocks more for later.`;

/** Why the planner prefers this run, in short sentences. */
export const linesOf = ({
  afterMenu,
  alternatives,
  proven,
  run,
}: Pick<
  Planner.Plan,
  "afterMenu" | "alternatives" | "proven" | "run"
>): readonly string[] => {
  if (run === null) {
    return [];
  }

  return [
    `${count(run.goals.length, "goal")} in one run.`,
    ...Array.map(alternatives, alternativeText),
    ...(Array.isReadonlyArrayNonEmpty(run.opens)
      ? [`It puts ${count(run.opens.length, "more goal")} within reach.`]
      : []),
    ...(afterMenu === null
      ? []
      : [`Do the menu purchases first and a run could get ${afterMenu}.`]),
    ...(proven ? [] : ["There may be a better one: we stopped searching."]),
  ];
};
