import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option } from "effect";
import { useState } from "react";
import type { ReactNode } from "react";

import type { Catalog } from "#catalog";
import type { Planner } from "#planner/schema";
import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";
import * as GoalCard from "#ui/utils/goal-card.ts";
import * as Lookup from "#ui/utils/lookup.ts";

import { startRunAtom } from "../stores/start-run.ts";
import * as Reason from "../utils/reason.ts";
import { GoalList } from "./goal-list.tsx";
import { Moments } from "./moments.tsx";
import { RunSheet } from "./run-sheet.tsx";
import type { PieceActionsProps } from "./run-sheet.tsx";

const notices: Readonly<Record<Planner.Run["kind"], string | null>> = {
  complete: null,
  luck: "This run depends on luck: you may get nothing.",
  partial:
    "This run tries goals with something unconfirmed: they may not be completed.",
  progress:
    "This run completes no goals: it brings the cumulative ones closer.",
};

const goalTitles: Readonly<Record<Planner.Run["kind"], string>> = {
  complete: "Goals",
  luck: "Goals to try",
  partial: "Goals to try",
  progress: "Goals to bring closer",
};

const VetoPiece = ({ name, piece }: PieceActionsProps) => {
  const send = useAtomSet(sessionAtom);

  return (
    <button
      aria-label={`Skip ${name} for this run`}
      className="button red compact"
      onClick={() => {
        send(Session.Message.ToggledVeto({ id: piece.id, kind: "items" }));
      }}
      type="button"
    >
      Skip it this run
    </button>
  );
};

export interface NextRunProps {
  readonly catalog: Catalog.Catalog;
  readonly dlcs: readonly string[];
  readonly plan: Planner.Plan;
}

const Vetoes = ({ run }: { readonly run: Planner.Run }) => {
  const { vetoes } = useAtomValue(sessionAtom);
  const send = useAtomSet(sessionAtom);
  const skipped =
    vetoes.characters.length + vetoes.items.length + vetoes.stages.length;

  return (
    <div className="buttons">
      <button
        className="button blue compact"
        onClick={() => {
          send(
            Session.Message.ToggledVeto({
              id: run.character,
              kind: "characters",
            })
          );
        }}
        type="button"
      >
        Other character
      </button>
      <button
        className="button blue compact"
        onClick={() => {
          send(Session.Message.ToggledVeto({ id: run.stage, kind: "stages" }));
        }}
        type="button"
      >
        Other stage
      </button>
      {skipped > 0 && (
        <button
          className="button blue compact"
          onClick={() => {
            send(Session.Message.ClearedVetoes());
          }}
          type="button"
        >
          Bring back {skipped} skipped
        </button>
      )}
    </div>
  );
};

const RunView = ({
  catalog,
  children,
  dlcs,
  plan,
  run,
}: NextRunProps & {
  readonly children: ReactNode;
  readonly run: Planner.Run;
}) => {
  const start = useAtomSet(startRunAtom);
  const shownPlan = { ...plan, run };
  const extras = GoalCard.findAll(
    catalog,
    shownPlan,
    Array.map(run.extras, ({ id }) => id)
  );
  const notice = notices[run.kind];

  return (
    <section aria-label="Next run" className="run">
      <div className="run-column">
        <div className="panel slate sheet">
          <h1>Next run</h1>
          <h2>
            {Lookup.nameById(catalog, run.character)} in{" "}
            {Lookup.nameById(catalog, run.stage)}
          </h2>
          {notice !== null && (
            <p className="warning" role="note">
              {notice}
            </p>
          )}
          <RunSheet
            Actions={VetoPiece}
            catalog={catalog}
            dlcs={dlcs}
            run={run}
          />
          <Vetoes run={run} />
        </div>
        {children}
      </div>
      <div className="run-column">
        <button
          className="button green big start"
          onClick={() => {
            start(run);
          }}
          type="button"
        >
          Start
        </button>
        <section
          aria-label={goalTitles[run.kind]}
          className="panel grey run-goals"
        >
          <h2>
            {goalTitles[run.kind]} <b>{run.goals.length}</b>
          </h2>
          <Moments
            cards={GoalCard.findAll(
              catalog,
              shownPlan,
              Array.map(run.goals, ({ id }) => id)
            )}
            run={run}
          />
          {Array.isReadonlyArrayNonEmpty(extras) && (
            <section aria-label="Extras, no guarantee">
              <details className="moment">
                <summary>
                  Extras, no guarantee <small>{extras.length}</small>
                </summary>
                <GoalList cards={extras} />
              </details>
            </section>
          )}
        </section>
      </div>
    </section>
  );
};

const alternativeTitles: Readonly<Record<Planner.Alternative["kind"], string>> =
  { "opens-more": "Run that unlocks more", shorter: "Shorter run" };

export const RunChoice = ({
  catalog,
  dlcs,
  plan,
  run,
}: NextRunProps & { readonly run: Planner.Run }) => {
  const [chosenKind, setChosenKind] = useState("best");
  const shownRun = Option.match(
    Array.findFirst(plan.alternatives, ({ kind }) => kind === chosenKind),
    { onNone: () => run, onSome: (alternative) => alternative.run }
  );
  const choices = [
    { kind: "best", title: "Best run" },
    ...Array.map(plan.alternatives, ({ kind }) => ({
      kind,
      title: alternativeTitles[kind],
    })),
  ];

  return (
    <RunView
      catalog={catalog}
      dlcs={dlcs}
      key={`${shownRun.character} ${shownRun.stage}`}
      plan={plan}
      run={shownRun}
    >
      <section aria-label="Why this run" className="panel grey why">
        <h2>Why this run</h2>
        {Array.map(Reason.linesOf(plan), (line) => (
          <p key={line}>{line}</p>
        ))}
        {choices.length > 1 && (
          <div className="buttons">
            {Array.map(choices, ({ kind, title }) => (
              <button
                aria-pressed={
                  kind === chosenKind || (kind === "best" && shownRun === run)
                }
                className="button blue compact"
                key={kind}
                onClick={() => {
                  setChosenKind(kind);
                }}
                type="button"
              >
                {title}
              </button>
            ))}
          </div>
        )}
      </section>
    </RunView>
  );
};
