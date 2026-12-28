import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option, String } from "effect";
import type { Data } from "effect";
import { useState } from "react";
import type { ReactNode } from "react";

import type { Catalog } from "#contracts";
import { GoalList, GoalPicture } from "#ui/components/goal.tsx";
import type { CardProps, GoalLook } from "#ui/components/goal.tsx";
import type * as Guide from "#ui/stores/guide.ts";
import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";
import * as GoalCard from "#ui/utils/goal-card.ts";
import * as Lookup from "#ui/utils/lookup.ts";

import { withSoftBreaks } from "../utils/soft-breaks.ts";

const MOST_RESULTS = 8;

interface ClosingProps {
  readonly catalog: Catalog.Catalog;
  readonly closing: Data.TaggedEnum.Value<Session.RunPhase, "Closing">;
  readonly guide: Guide.Guide;
}

const Findings = ({ catalog, closing, guide }: ClosingProps) => {
  const { maybeProgress } = useAtomValue(sessionAtom);
  const send = useAtomSet(sessionAtom);
  const [query, setQuery] = useState("");
  const marks = Option.match(maybeProgress, {
    onNone: () => ({}),
    onSome: (progress) => progress.marks,
  });
  const known = new Set([
    ...Array.map(guide.run.goals, ({ id }) => id),
    ...closing.findings,
    ...Array.map(
      Array.filter(
        Object.entries(marks),
        ([, { status }]) => status === "confirmed"
      ),
      ([id]) => id
    ),
  ]);
  const candidates = Array.filter(
    catalog.objectives,
    ({ id }) => !known.has(id)
  );
  const wanted = query.trim().toLowerCase();
  const results = String.isEmpty(wanted)
    ? []
    : Array.take(
        Array.filter(candidates, ({ name, trigger }) =>
          `${name} ${trigger}`.toLowerCase().includes(wanted)
        ),
        MOST_RESULTS
      );
  const seenBySteam = Array.filter(candidates, ({ id }) =>
    closing.detectedBySteam.includes(id)
  );

  const addButton = (objective: Catalog.Objective, reason: string) => (
    <li key={objective.id}>
      <button
        className="result-button"
        onClick={() => {
          send(Session.Message.AddedFinding({ entryId: objective.id }));
        }}
        type="button"
      >
        <b>+ {objective.name}</b> <small>{reason}</small>
      </button>
    </li>
  );

  return (
    <section aria-label="Anything else" className="panel grey">
      <h2>Anything else?</h2>
      {Array.isReadonlyArrayNonEmpty(seenBySteam) && (
        <>
          <p>Steam also shows these, and your guide doesn&apos;t:</p>
          <ul className="results">
            {Array.map(seenBySteam, (objective) =>
              addButton(objective, objective.trigger)
            )}
          </ul>
        </>
      )}
      <label className="field">
        Find something you got by surprise
        <input
          onChange={({ currentTarget }) => {
            setQuery(currentTarget.value);
          }}
          type="search"
          value={query}
        />
      </label>
      <ul className="results">
        {Array.map(results, (objective) =>
          addButton(objective, objective.trigger)
        )}
      </ul>
      {Array.isReadonlyArrayNonEmpty(closing.findings) && (
        <ul aria-label="Added" className="results">
          {Array.map(closing.findings, (id) => (
            <li key={id}>
              <button
                aria-label={`Remove ${Lookup.nameById(catalog, id)}`}
                className="result-button added"
                onClick={() => {
                  send(Session.Message.RemovedFinding({ entryId: id }));
                }}
                type="button"
              >
                ✓ {Lookup.nameById(catalog, id)} <small>Remove</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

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
  const { maybeEnding } = useAtomValue(sessionAtom);
  const send = useAtomSet(sessionAtom);
  const isSaving = Option.isSome(maybeEnding);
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
