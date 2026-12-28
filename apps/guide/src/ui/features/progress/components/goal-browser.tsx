import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option, Record, String } from "effect";
import { AsyncResult } from "effect/reactivity";
import { useState } from "react";

import type { Progress } from "#api";
import type { Catalog } from "#catalog";
import type { Planner } from "#planner/schema";
import { GoalPicture, GoalText } from "#ui/components/goal.tsx";
import { count } from "#ui/utils/count.ts";
import * as GoalCard from "#ui/utils/goal-card.ts";
import * as Pending from "#ui/utils/pending.ts";

import { markEntriesAtom } from "../api/marks.ts";
import * as Blocked from "../utils/blocked.ts";

const PAGE = 40;

const facets = [
  { title: "All", value: "all" },
  { title: "Achievements", value: "achievement" },
  { title: "Unlocks", value: "unlock" },
  { title: "Collection", value: "collection" },
  { title: "Secrets", value: "secret" },
] as const;

const statuses = [
  { title: "Still to do", value: "pending" },
  { title: "With something unconfirmed", value: "gaps" },
  { title: "Done", value: "done" },
] as const;

interface BrowserProps {
  readonly catalog: Catalog.Catalog;
  readonly plan: Planner.Plan;
  readonly progress: Progress.Progress;
}

const Why = ({
  blocker,
  catalog,
}: {
  readonly blocker: Planner.Blocker;
  readonly catalog: Catalog.Catalog;
}) => {
  const first = Option.getOrNull(
    Option.flatMap(Option.fromUndefinedOr(blocker.first), (id) =>
      GoalCard.find(catalog, { run: null }, id)
    )
  );

  return (
    <p className="hint">
      {Blocked.textOf(catalog, blocker)}
      {first !== null &&
        blocker.first !== blocker.goal &&
        ` Start here: ${first.isHidden ? "a hidden secret" : first.task}`}
    </p>
  );
};

interface Draft {
  readonly changes: Record.ReadonlyRecord<string, boolean>;
  readonly isSent: boolean;
  /** Once the profile moves on, the draft is either saved or out of date. */
  readonly revision: number;
}

/** Tick as many as needed and save them together: one step to undo. */
export const GoalBrowser = ({ catalog, plan, progress }: BrowserProps) => {
  const markEntries = useAtomSet(markEntriesAtom);
  const marking = useAtomValue(markEntriesAtom);
  const [query, setQuery] = useState("");
  const [facet, setFacet] = useState("all");
  const [status, setStatus] = useState("pending");
  const [shown, setShown] = useState(PAGE);
  const [draft, setDraft] = useState<Draft>({
    changes: {},
    isSent: false,
    revision: progress.revision,
  });

  const changes = draft.revision === progress.revision ? draft.changes : {};
  const hasFailed = AsyncResult.isFailure(marking) && !marking.waiting;
  const isSaving =
    draft.isSent && draft.revision === progress.revision && !hasFailed;
  const packs = new Set<string>(["base", ...(progress.setup?.dlcs ?? [])]);
  const excluded = new Set(Array.map(plan.excluded, ({ goal }) => goal));
  const blockers = new Map(
    Array.map(plan.blockers, (blocker) => [blocker.goal, blocker] as const)
  );
  const isDone = (id: string) => progress.marks[id]?.status === "confirmed";
  const wanted = query.trim().toLowerCase();
  const matches = Array.filter(catalog.objectives, (objective) => {
    const {
      facets: counted,
      id,
      name,
      pack,
      trigger,
      verification,
    } = objective;
    const hasStatus =
      isDone(id) === (status === "done") &&
      (status !== "gaps" || Array.isReadonlyArrayNonEmpty(verification.gaps));

    return (
      packs.has(pack) &&
      !excluded.has(id) &&
      hasStatus &&
      (facet === "all" || Array.some(counted, (one) => one === facet)) &&
      (String.isEmpty(wanted) ||
        `${name} ${trigger}`.toLowerCase().includes(wanted))
    );
  });
  const entries = Object.entries(changes);

  const toggle = (id: string) => {
    setDraft({
      changes: Record.has(changes, id)
        ? Record.remove(changes, id)
        : Record.set(changes, id, !isDone(id)),
      isSent: false,
      revision: progress.revision,
    });
  };

  return (
    <section aria-label="All your goals" className="panel grey">
      <h2>All your goals</h2>
      <div className="filters">
        <label className="field">
          Search
          <input
            onChange={({ currentTarget }) => {
              setQuery(currentTarget.value);
              setShown(PAGE);
            }}
            type="search"
            value={query}
          />
        </label>
        <label className="field">
          Counter
          <select
            onChange={({ currentTarget }) => {
              setFacet(currentTarget.value);
              setShown(PAGE);
            }}
            value={facet}
          >
            {Array.map(facets, ({ title, value }) => (
              <option key={value} value={value}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Show
          <select
            onChange={({ currentTarget }) => {
              setStatus(currentTarget.value);
              setShown(PAGE);
            }}
            value={status}
          >
            {Array.map(statuses, ({ title, value }) => (
              <option key={value} value={value}>
                {title}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>{count(matches.length, "goal")}</p>
      <ul className="goals">
        {Array.map(Array.take(matches, shown), (objective) => {
          const { id } = objective;
          const card = GoalCard.fromPending(
            isDone(id)
              ? { isHidden: false, objective }
              : Option.getOrElse(
                  Pending.findPendingGoal(catalog, plan, id),
                  () => ({ isHidden: true, objective })
                )
          );
          const blocker = blockers.get(id);

          return (
            <li className="goal" key={id}>
              <input
                aria-label={card.isHidden ? "Hidden secret" : card.task}
                checked={changes[id] ?? isDone(id)}
                className="tick"
                disabled={isSaving}
                onChange={() => {
                  toggle(id);
                }}
                type="checkbox"
              />
              <GoalPicture card={card} />
              <div>
                <GoalText card={card} />
                {blocker !== undefined && !isDone(id) && (
                  <Why blocker={blocker} catalog={catalog} />
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {matches.length > shown && (
        <button
          className="button blue compact"
          onClick={() => {
            setShown(shown + PAGE);
          }}
          type="button"
        >
          Show more
        </button>
      )}
      {(Array.isReadonlyArrayNonEmpty(entries) || isSaving) && (
        <div className="save-bar">
          {hasFailed && draft.isSent && (
            <p role="alert">
              We couldn&apos;t confirm that it was saved. Try again.
            </p>
          )}
          <button
            className="button green"
            disabled={isSaving}
            onClick={() => {
              setDraft({ ...draft, isSent: true });
              markEntries(
                Array.map(entries, ([entryId, isConfirmed]) => ({
                  entryId,
                  status: isConfirmed ? "confirmed" : "denied",
                }))
              );
            }}
            type="button"
          >
            {isSaving ? "Saving…" : `Save ${count(entries.length, "change")}`}
          </button>
        </div>
      )}
    </section>
  );
};
