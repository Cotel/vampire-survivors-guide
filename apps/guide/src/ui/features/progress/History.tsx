import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, DateTime, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import { useState } from "react";

import { Failure } from "#connection";
import type { Progress } from "#contracts";

import { undoOperationAtom } from "./marks.ts";

const kindNames: Readonly<Record<Progress.Operation["kind"], string>> = {
  import: "Import",
  manual: "By hand",
  run: "Run",
};

const date = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});

const timeOf = (at: string): string =>
  Option.match(DateTime.make(at), {
    onNone: () => at,
    onSome: DateTime.formatIntl(date),
  });

const textOf = ({ cleared, confirmed, denied }: Progress.Summary): string => {
  const parts = Array.filter(
    [
      { amount: confirmed, text: `${confirmed} confirmed` },
      { amount: denied, text: `${denied} marked as missing` },
      { amount: cleared, text: `${cleared} cleared` },
    ],
    ({ amount }) => amount > 0
  );

  return Array.isReadonlyArrayEmpty(parts)
    ? "Counters updated"
    : Array.join(
        Array.map(parts, ({ text }) => text),
        ", "
      );
};

export const History = ({
  operations,
}: Pick<Progress.Progress, "operations">) => {
  const undo = useAtomSet(undoOperationAtom);
  const undoing = useAtomValue(undoOperationAtom);
  const [sentId, setSentId] = useState("");
  const hasFailed = AsyncResult.isFailure(undoing) && !undoing.waiting;
  const isSaving =
    !hasFailed &&
    Array.some(
      operations,
      ({ operationId, undone }) => operationId === sentId && !undone
    );

  return (
    Array.isReadonlyArrayNonEmpty(operations) && (
      <section aria-label="Latest changes" className="panel grey">
        <h2>Latest changes</h2>
        {hasFailed && sentId !== "" && (
          <p role="alert">
            {Option.match(AsyncResult.error(undoing), {
              onNone: () => "We couldn't undo it. Try again.",
              onSome: Failure.textOf,
            })}
          </p>
        )}
        <ul className="history">
          {Array.map(
            Array.reverse(operations),
            ({ at, kind, operationId, summary, undone }) => (
              <li key={operationId}>
                <span>
                  <b>{kindNames[kind]}</b>: {textOf(summary)}
                  <small>
                    {timeOf(at)}
                    {undone && ", undone"}
                  </small>
                </span>
                {!undone && (
                  <button
                    className="button red compact"
                    disabled={isSaving}
                    onClick={() => {
                      setSentId(operationId);
                      undo(operationId);
                    }}
                    type="button"
                  >
                    {isSaving && sentId === operationId ? "Undoing…" : "Undo"}
                  </button>
                )}
              </li>
            )
          )}
        </ul>
      </section>
    )
  );
};
