import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option } from "effect";
import type { ReactNode } from "react";

import { GoalPicture } from "#ui/components/goal.tsx";
import type { CardProps } from "#ui/components/goal.tsx";
import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";
import * as GoalCard from "#ui/utils/goal-card.ts";

import { withSoftBreaks } from "../utils/soft-breaks.ts";
import { Findings } from "./findings.tsx";
import type { ClosingProps } from "./findings.tsx";
import { GoalList } from "./goal-list.tsx";
import type { GoalLook } from "./goal-list.tsx";

const ResultTick = ({
  card,
  children,
}: CardProps & { readonly children: ReactNode }) => {
  const session = useAtomValue(sessionAtom);
  const send = useAtomSet(sessionAtom);
  const { phase } = session;
  const isClosing = Session.RunPhase.$is("Closing")(phase);
  const wasTicked = Option.exists(Session.activeRun(session), ({ guide }) =>
    guide.achieved.includes(card.id)
  );

  return (
    <label>
      <input
        aria-label={card.isPickup ? card.name : undefined}
        checked={isClosing && phase.achieved.includes(card.id)}
        className="tick"
        disabled={Option.isSome(Session.pendingEnding(session))}
        onChange={() => {
          send(Session.Message.ToggledResult({ goalId: card.id }));
        }}
        type="checkbox"
      />
      <GoalPicture card={card} />
      <span>
        {children}
        {isClosing && phase.detectedBySteam.includes(card.id) && (
          <span className="tag">Steam has it</span>
        )}
        {wasTicked && <span className="tag">Ticked while playing</span>}
      </span>
    </label>
  );
};

const ResultGoal = ({ card }: CardProps) => (
  <li className="goal">
    <ResultTick card={card}>
      {card.task}
      <small className="gives">{card.name}</small>
    </ResultTick>
  </li>
);

const ResultPickup = ({ card }: CardProps) => (
  <li className="pickup">
    <ResultTick card={card}>{withSoftBreaks(card.name)}</ResultTick>
  </li>
);

const result: GoalLook = { Goal: ResultGoal, Pickup: ResultPickup };

/** Nothing comes ticked: the player says what they really got. */
export const Closing = (props: ClosingProps) => {
  const { catalog, guide } = props;
  const session = useAtomValue(sessionAtom);
  const send = useAtomSet(sessionAtom);
  const isSaving = Option.isSome(Session.pendingEnding(session));
  const cards = GoalCard.findAll(
    catalog,
    guide,
    Array.map(guide.run.goals, ({ id }) => id)
  );

  return (
    <div className="columns">
      <section aria-label="Run result" className="panel slate sheet">
        <h1>What did you get?</h1>
        <button
          className="button blue"
          disabled={isSaving}
          onClick={() => {
            send(Session.Message.ConfirmedEveryGoal());
          }}
          type="button"
        >
          I got them all
        </button>
        <GoalList cards={cards} look={result} />
      </section>
      <div className="side-column">
        <Findings {...props} />
        <div className="buttons ending">
          <button
            className="button green big"
            disabled={isSaving}
            onClick={() => {
              send(Session.Message.ConfirmedResult());
            }}
            type="button"
          >
            {isSaving ? "Saving…" : "Save result"}
          </button>
          <button
            className="button blue"
            disabled={isSaving}
            onClick={() => {
              send(Session.Message.LeftClosing());
            }}
            type="button"
          >
            Back to the run
          </button>
        </div>
      </div>
    </div>
  );
};
