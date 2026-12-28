import { Array, Option } from "effect";
import type { ReactNode } from "react";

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
