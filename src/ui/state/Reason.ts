import { Array } from "effect";

import type { Planner } from "#contracts";

/** `count(1, "goal")` is "1 goal"; `count(2, "goal")` is "2 goals". */
export const count = (
  amount: number,
  noun: string,
  plural = `${noun}s`
): string => `${amount.toLocaleString("en")} ${amount === 1 ? noun : plural}`;

type Kind = Planner.Run["kind"];

/** Only a `complete` run promises its goals: the others must not sound like it. */
const runTexts: Readonly<Record<Kind, (goals: number) => string>> = {
  complete: (goals) => `${count(goals, "goal")} in one run.`,
  luck: (goals) => `${count(goals, "goal")} to try in one run.`,
  partial: (goals) => `${count(goals, "goal")} to try in one run.`,
  progress: (goals) => `${count(goals, "goal")} closer in one run.`,
};

const alternativeTexts: Readonly<Record<Kind, (goals: number) => string>> = {
  complete: (goals) => `gets ${goals}`,
  luck: (goals) => `tries ${goals}`,
  partial: (goals) => `tries ${goals}`,
  progress: (goals) => `brings ${goals} closer`,
};

const alternativeText = ({ kind, run }: Planner.Alternative): string => {
  const result = alternativeTexts[run.kind](run.goals.length);

  return kind === "shorter"
    ? `The shorter run ${result} by minute ${run.exitMinute}.`
    : `Another run ${result}, but unlocks more for later.`;
};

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
    runTexts[run.kind](run.goals.length),
    ...Array.map(alternatives, alternativeText),
    ...(Array.isReadonlyArrayNonEmpty(run.opens)
      ? [
          `It ${run.kind === "complete" ? "puts" : "could put"} ${count(run.opens.length, "more goal")} within reach.`,
        ]
      : []),
    ...(afterMenu === null
      ? []
      : [`Do the menu purchases first and a run could get ${afterMenu}.`]),
    ...(proven ? [] : ["There may be a better one: we stopped searching."]),
  ];
};
