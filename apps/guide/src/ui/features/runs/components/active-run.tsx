import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option } from "effect";

import type { Catalog } from "#contracts";
import { Sprite } from "#ui/components/sprite.tsx";
import * as Guide from "#ui/stores/guide.ts";
import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";
import * as GoalCard from "#ui/utils/goal-card.ts";
import * as Lookup from "#ui/utils/lookup.ts";

import { DiscardRun } from "./discard-run.tsx";
import { FollowGoal, FollowPickup } from "./follow-goal.tsx";
import type { GoalLook } from "./goal-list.tsx";
import { Moments } from "./moments.tsx";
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
