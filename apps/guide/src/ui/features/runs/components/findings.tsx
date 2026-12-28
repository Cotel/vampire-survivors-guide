import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option, String } from "effect";
import type { Data } from "effect";
import { useState } from "react";

import type { Catalog } from "#catalog";
import type * as Guide from "#ui/stores/guide.ts";
import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";
import * as Lookup from "#ui/utils/lookup.ts";

const MOST_RESULTS = 8;

export interface ClosingProps {
  readonly catalog: Catalog.Catalog;
  readonly closing: Data.TaggedEnum.Value<Session.RunPhase, "Closing">;
  readonly guide: Guide.Guide;
}

export const Findings = ({ catalog, closing, guide }: ClosingProps) => {
  const session = useAtomValue(sessionAtom);
  const { maybeProgress } = session;
  const isSaving = Option.isSome(Session.pendingEnding(session));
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
        disabled={isSaving}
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
          disabled={isSaving}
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
                disabled={isSaving}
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
