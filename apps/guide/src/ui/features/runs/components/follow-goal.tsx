import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Option } from "effect";

import { GoalPicture, GoalText } from "#ui/components/goal.tsx";
import type { CardProps } from "#ui/components/goal.tsx";
import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";

import { withSoftBreaks } from "../utils/soft-breaks.ts";
import { ReportImpossible } from "./report-impossible.tsx";

const useAchieved = (id: string): boolean => {
  const session = useAtomValue(sessionAtom);

  return Option.exists(Session.activeRun(session), ({ guide }) =>
    guide.achieved.includes(id)
  );
};

export const FollowGoal = ({ card }: CardProps) => {
  const isAchieved = useAchieved(card.id);
  const send = useAtomSet(sessionAtom);

  return (
    <li className="goal" data-done={isAchieved}>
      <input
        aria-label={card.task}
        checked={isAchieved}
        className="tick"
        onChange={() => {
          send(Session.Message.ToggledGoal({ goalId: card.id }));
        }}
        type="checkbox"
      />
      <GoalPicture card={card} />
      <div>
        <GoalText card={card}>
          {!isAchieved && <ReportImpossible id={card.id} name={card.task} />}
        </GoalText>
      </div>
    </li>
  );
};

export const FollowPickup = ({ card }: CardProps) => {
  const isAchieved = useAchieved(card.id);
  const send = useAtomSet(sessionAtom);

  return (
    <li className="pickup" data-done={isAchieved}>
      <label>
        <input
          aria-label={card.name}
          checked={isAchieved}
          className="tick"
          onChange={() => {
            send(Session.Message.ToggledGoal({ goalId: card.id }));
          }}
          type="checkbox"
        />
        <GoalPicture card={card} />
        <span>{withSoftBreaks(card.name)}</span>
      </label>
    </li>
  );
};
