import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option } from "effect";
import { useState } from "react";

import type { Catalog } from "#contracts";
import { GoalPicture, GoalText, Moments } from "#ui/components/goal.tsx";
import type { CardProps, GoalLook } from "#ui/components/goal.tsx";
import { Sprite } from "#ui/components/sprite.tsx";
import * as Guide from "#ui/stores/guide.ts";
import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";
import * as GoalCard from "#ui/utils/goal-card.ts";
import * as Lookup from "#ui/utils/lookup.ts";

import { withSoftBreaks } from "../utils/soft-breaks.ts";
import { ReportImpossible } from "./report-impossible.tsx";
import { RunSheet } from "./run-sheet.tsx";
import type { PieceActionsProps } from "./run-sheet.tsx";

/** What the goals need, in sight while the player scrolls through them on a phone. */
const Essentials = ({
  catalog,
  guide,
}: {
  readonly catalog: Catalog.Catalog;
  readonly guide: Guide.Guide;
}) => (
  <ul aria-label="Pieces you need" className="essentials">
    {Array.map(
      Array.filter(
        Guide.pieces(guide.run),
        ({ fromFloor, role }) => role !== "advice" && !fromFloor
      ),
      ({ id }) => (
        <li data-held={guide.held.includes(id)} key={id}>
          <Sprite id={id} name={Lookup.nameById(catalog, id)} />
          <span className="sr-only">{Lookup.nameById(catalog, id)}</span>
        </li>
      )
    )}
  </ul>
);

const useAchieved = (id: string): boolean => {
  const session = useAtomValue(sessionAtom);

  return Option.exists(Session.activeRun(session), ({ guide }) =>
    guide.achieved.includes(id)
  );
};

const FollowGoal = ({ card }: CardProps) => {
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

const FollowPickup = ({ card }: CardProps) => {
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

const follow: GoalLook = { Goal: FollowGoal, Pickup: FollowPickup };

const FollowPiece = ({ name, piece }: PieceActionsProps) => {
  const session = useAtomValue(sessionAtom);
  const send = useAtomSet(sessionAtom);
  const isHeld = Option.exists(Session.activeRun(session), ({ guide }) =>
    guide.held.includes(piece.id)
  );

  return (
    <div className="buttons">
      <button
        aria-pressed={isHeld}
        className="button green compact"
        onClick={() => {
          send(Session.Message.ToggledPiece({ itemId: piece.id }));
        }}
        type="button"
      >
        {isHeld ? "I don't have it" : "Got it"}
      </button>
      {!isHeld && <ReportImpossible id={piece.id} name={name} />}
    </div>
  );
};

const DiscardRun = () => {
  const { maybeEnding } = useAtomValue(sessionAtom);
  const send = useAtomSet(sessionAtom);
  const [isAsking, setIsAsking] = useState(false);

  if (!isAsking) {
    return (
      <button
        className="button red"
        onClick={() => {
          setIsAsking(true);
        }}
        type="button"
      >
        Discard
      </button>
    );
  }

  return (
    <div className="panel grey">
      <p>Discard this run? Nothing you ticked in it will be saved.</p>
      <div className="buttons">
        <button
          className="button red compact"
          disabled={Option.isSome(maybeEnding)}
          onClick={() => {
            send(Session.Message.DiscardedRun());
          }}
          type="button"
        >
          Discard it
        </button>
        <button
          className="button blue compact"
          onClick={() => {
            setIsAsking(false);
          }}
          type="button"
        >
          Keep playing
        </button>
      </div>
    </div>
  );
};

/** A run saved by a version of the app this one cannot read. */
export const UnreadableRun = () => (
  <section aria-label="Run in progress" className="panel slate sheet">
    <h1>Run in progress</h1>
    <p>
      This run was started with another version of the guide and can&apos;t be
      shown here. Reload the page, or discard it to get a new one.
    </p>
    <DiscardRun />
  </section>
);

export const ActiveRun = ({
  catalog,
  dlcs,
  guide,
}: {
  readonly catalog: Catalog.Catalog;
  readonly dlcs: readonly string[];
  readonly guide: Guide.Guide;
}) => {
  const { phase } = useAtomValue(sessionAtom);
  const send = useAtomSet(sessionAtom);
  const { achieved, held, postponed, run } = guide;
  const isAdapting = Session.RunPhase.$is("Adapting")(phase);
  const later = GoalCard.findAll(catalog, { run }, postponed);

  return (
    <section aria-label="Run in progress" className="columns">
      <div className="main-column">
        <Essentials catalog={catalog} guide={guide} />
        {isAdapting && (
          <output className="status">Changing the rest of the run…</output>
        )}
        <section aria-label="Goals" className="panel grey run-goals">
          <h1>
            Goals{" "}
            <b>
              {achieved.length}/{run.goals.length}
            </b>
          </h1>
          <Moments
            achieved={achieved}
            cards={GoalCard.findAll(
              catalog,
              { run },
              Array.map(run.goals, ({ id }) => id)
            )}
            look={follow}
            run={run}
          />
          {Array.isReadonlyArrayNonEmpty(later) && (
            <section aria-label="Left for another run">
              <h2>Left for another run</h2>
              <ul>
                {Array.map(later, ({ id, isHidden, task }) => (
                  <li key={id}>{isHidden ? "A hidden secret" : task}</li>
                ))}
              </ul>
            </section>
          )}
        </section>
        <div className="buttons ending">
          <button
            className="button green big"
            disabled={isAdapting}
            onClick={() => {
              send(Session.Message.OpenedClosing());
            }}
            type="button"
          >
            Finish run
          </button>
          <DiscardRun />
        </div>
      </div>
      <div className="side-column">
        <div className="panel slate sheet">
          <h2>
            {Lookup.nameById(catalog, run.character)} in{" "}
            {Lookup.nameById(catalog, run.stage)}
          </h2>
          <RunSheet
            Actions={FollowPiece}
            catalog={catalog}
            dlcs={dlcs}
            held={held}
            run={run}
          />
        </div>
      </div>
    </section>
  );
};
