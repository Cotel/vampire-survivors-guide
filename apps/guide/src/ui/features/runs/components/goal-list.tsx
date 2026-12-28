import { Array } from "effect";
import type { ComponentType } from "react";

import { GoalPicture, GoalText } from "#ui/components/goal.tsx";
import type { CardProps } from "#ui/components/goal.tsx";
import type * as GoalCard from "#ui/utils/goal-card.ts";

import { withSoftBreaks } from "../utils/soft-breaks.ts";

const PlainGoal = ({ card }: CardProps) => (
  <li className="goal">
    <GoalPicture card={card} />
    <div>
      <GoalText card={card} />
    </div>
  </li>
);

const PlainPickup = ({ card }: CardProps) => (
  <li className="pickup">
    <GoalPicture card={card} />
    <span>{withSoftBreaks(card.name)}</span>
  </li>
);

export interface GoalLook {
  readonly Goal: ComponentType<CardProps>;
  readonly Pickup: ComponentType<CardProps>;
}

const plain: GoalLook = { Goal: PlainGoal, Pickup: PlainPickup };

/** Goals with something to read as rows, and plain pickups as a grid. */
export const GoalList = ({
  cards,
  look = plain,
}: {
  readonly cards: readonly GoalCard.GoalCard[];
  readonly look?: GoalLook | undefined;
}) => {
  const { Goal, Pickup } = look;
  const pickups = Array.filter(cards, ({ isPickup }) => isPickup);
  const goals = Array.filter(cards, ({ isPickup }) => !isPickup);

  return (
    <>
      {Array.isReadonlyArrayNonEmpty(goals) && (
        <ul className="goals">
          {Array.map(goals, (card) => (
            <Goal card={card} key={card.id} />
          ))}
        </ul>
      )}
      {Array.isReadonlyArrayNonEmpty(pickups) && (
        <>
          <p className="label">Pick up</p>
          <ul className="pickups">
            {Array.map(pickups, (card) => (
              <Pickup card={card} key={card.id} />
            ))}
          </ul>
        </>
      )}
    </>
  );
};
