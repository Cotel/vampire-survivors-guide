import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option } from "effect";

import type { Catalog } from "#catalog";
import type { Planner } from "#planner/schema";
import { Sprite } from "#ui/components/sprite.tsx";
import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";
import * as GoalCard from "#ui/utils/goal-card.ts";

const FIRST = 5;

const MenuRow = ({
  action,
  card,
}: {
  readonly action: Planner.MenuAction;
  readonly card: GoalCard.GoalCard;
}) => {
  const { maybeAnswering } = useAtomValue(sessionAtom);
  const send = useAtomSet(sessionAtom);

  return (
    <li className="goal">
      <span className="slot small">
        <Sprite
          id={Option.getOrElse(card.maybePicture, () => "")}
          name={card.name}
        />
      </span>
      <div>
        <p>{card.task}</p>
        {action.gold !== undefined && action.gold > 0 && (
          <p className="gives">{action.gold.toLocaleString("en")} gold</p>
        )}
      </div>
      <button
        aria-label={`Done: ${card.task}`}
        className="button blue compact"
        disabled={Option.isSome(maybeAnswering)}
        onClick={() => {
          send(
            Session.Message.AnsweredQuestion({
              factId: action.goal,
              owned: true,
            })
          );
        }}
        type="button"
      >
        Done
      </button>
    </li>
  );
};

/** What can be done without playing: the purchases that open the most come first. */
export const MenuActions = ({
  catalog,
  plan,
}: {
  readonly catalog: Catalog.Catalog;
  readonly plan: Planner.Plan;
}) => {
  const rows = Array.getSomes(
    Array.map(plan.menu, (action) =>
      Option.map(GoalCard.find(catalog, plan, action.goal), (card) => ({
        action,
        card,
      }))
    )
  );
  const [first, rest] = Array.splitAt(rows, FIRST);

  return (
    Array.isReadonlyArrayNonEmpty(rows) && (
      <section aria-label="From the menu" className="panel grey">
        <h2>Before you play</h2>
        {Array.some(plan.menu, ({ confirmGold }) => confirmGold) && (
          <p className="hint">If you have the gold for it:</p>
        )}
        <ul className="goals">
          {Array.map(first, (row) => (
            <MenuRow key={row.action.goal} {...row} />
          ))}
        </ul>
        {Array.isReadonlyArrayNonEmpty(rest) && (
          <details>
            <summary>{rest.length} more in the menu</summary>
            <ul className="goals">
              {Array.map(rest, (row) => (
                <MenuRow key={row.action.goal} {...row} />
              ))}
            </ul>
          </details>
        )}
      </section>
    )
  );
};
