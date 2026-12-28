import { Array, Option } from "effect";
import type { ComponentType, ReactNode } from "react";

import type { Planner } from "#contracts";
import * as Moment from "#ui/features/runs/utils/moment.ts";
import * as Reason from "#ui/features/runs/utils/reason.ts";
import { withSoftBreaks } from "#ui/features/runs/utils/soft-breaks.ts";
import type * as GoalCard from "#ui/utils/goal-card.ts";

import { Sprite } from "./sprite.tsx";

export interface CardProps {
  readonly card: GoalCard.GoalCard;
}

/** What a goal says, without its controls. A secret stays closed until it is opened. */
export const GoalText = ({
  card,
  children,
}: CardProps & { readonly children?: ReactNode }) => {
  const content = (
    <>
      <p>{card.task}</p>
      <p className="gives">{card.name}</p>
      {Array.map(card.gaps, (gap) => (
        <p className="hint" key={gap}>
          Not confirmed: {gap}
        </p>
      ))}
      {Array.isReadonlyArrayNonEmpty(card.steps) && (
        <details>
          <summary>How</summary>
          <ol>
            {Array.map(card.steps, (step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </details>
      )}
      {children}
    </>
  );

  return card.isHidden ? (
    <details className="secret">
      <summary>Hidden secret</summary>
      {content}
    </details>
  ) : (
    content
  );
};

export const GoalPicture = ({ card }: CardProps) => (
  <span className="slot small">
    {card.isHidden ? (
      <span aria-hidden="true" className="initials">
        ?
      </span>
    ) : (
      <Sprite
        id={Option.getOrElse(card.maybePicture, () => "")}
        name={card.name}
      />
    )}
  </span>
);

export const PlainGoal = ({ card }: CardProps) => (
  <li className="goal">
    <GoalPicture card={card} />
    <div>
      <GoalText card={card} />
    </div>
  </li>
);

export const PlainPickup = ({ card }: CardProps) => (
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
  readonly look?: GoalLook;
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
  look = plain,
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
              : Reason.count(ids.length, "goal")}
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
