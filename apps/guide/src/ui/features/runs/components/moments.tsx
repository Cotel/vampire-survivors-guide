import { Array } from "effect";

import type { Planner } from "#planner/schema";
import { count } from "#ui/utils/count.ts";
import type * as GoalCard from "#ui/utils/goal-card.ts";

import * as Moment from "../utils/moment.ts";
import { GoalList } from "./goal-list.tsx";
import type { GoalLook } from "./goal-list.tsx";

interface MomentsProps {
  readonly achieved?: readonly string[];
  readonly cards: readonly GoalCard.GoalCard[];
  readonly look?: GoalLook;
  readonly run: Planner.Run;
}

const nothing: readonly string[] = [];

/** What is due now comes open; the rest waits folded under its minute. */
export const Moments = ({
  achieved = nothing,
  cards,
  look,
  run,
}: MomentsProps) => {
  const moments = Moment.inRun(run);

  return Array.map(moments, (moment) => {
    const ids = Array.map(moment.goals, ({ id }) => id);
    const done = Array.filter(ids, (id) => achieved.includes(id)).length;

    return (
      <details
        className="moment"
        key={moment.minute}
        open={Moment.isCurrent(moment, { achieved, moments })}
      >
        <summary>
          {Moment.titleOf(moment)}{" "}
          <small>
            {done > 0
              ? `${done} of ${ids.length} done`
              : count(ids.length, "goal")}
          </small>
        </summary>
        <GoalList
          cards={Array.filter(cards, ({ id }) => ids.includes(id))}
          look={look}
        />
      </details>
    );
  });
};
