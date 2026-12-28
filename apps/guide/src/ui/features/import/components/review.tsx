import { useAtomSet } from "@effect/atom-react";
import { Array, Option } from "effect";
import type { Data } from "effect";

import type { Progress } from "#api";
import type { Catalog } from "#catalog";
import { count } from "#ui/utils/count.ts";
import * as Lookup from "#ui/utils/lookup.ts";

import { importAtom } from "../stores/import-atom.ts";
import * as Import from "../stores/import.ts";
import { sourceNames } from "../utils/source-names.ts";

const discrepancyTexts: Readonly<
  Record<Progress.Discrepancy["reason"], string>
> = {
  denied: "You said you don't have it, but it is there.",
  missing: "You have it here, but it is not there.",
};

const Names = ({
  catalog,
  ids,
}: {
  readonly catalog: Catalog.Catalog;
  readonly ids: readonly string[];
}) => (
  <ul className="names">
    {Array.map(ids, (id) => (
      <li key={id}>{Lookup.nameById(catalog, id)}</li>
    ))}
  </ul>
);

export const Review = ({
  catalog,
  state,
}: {
  readonly catalog: Catalog.Catalog;
  readonly state: Data.TaggedEnum.Value<
    Import.Import,
    "Applying" | "Reviewing"
  >;
}) => {
  const send = useAtomSet(importAtom);
  const { accepted, observation, preview } = state;
  const isSaving = Import.Import.$is("Applying")(state);
  const canSave =
    Import.Import.$is("Reviewing")(state) && Import.hasChanges(state);
  const failure = Import.Import.$is("Reviewing")(state)
    ? Option.getOrNull(state.maybeFailure)
    : null;

  return (
    <section aria-label="Review the import" className="panel slate sheet">
      <h2>Found in {sourceNames[observation.source]}</h2>
      {failure !== null && <p role="alert">{failure}</p>}
      {Array.isReadonlyArrayNonEmpty(preview.additions) ? (
        <details>
          <summary>
            {count(preview.additions.length, "new entry", "new entries")}
          </summary>
          <Names catalog={catalog} ids={preview.additions} />
        </details>
      ) : (
        <p>Nothing new to add.</p>
      )}
      {observation.counters !== undefined && (
        <p>Your totals of enemies and pickups will be updated too.</p>
      )}
      {Array.isReadonlyArrayNonEmpty(preview.discrepancies) && (
        <>
          <h3>These don&apos;t match</h3>
          <p>We keep what you have here unless you tick them.</p>
          <ul className="goals">
            {Array.map(preview.discrepancies, ({ entryId, reason }) => (
              <li className="goal" key={entryId}>
                <label>
                  <input
                    checked={accepted.includes(entryId)}
                    className="tick"
                    disabled={isSaving}
                    onChange={() => {
                      send(Import.Message.ToggledDiscrepancy({ entryId }));
                    }}
                    type="checkbox"
                  />
                  <span>
                    {Lookup.nameById(catalog, entryId)}
                    <small className="gives">{discrepancyTexts[reason]}</small>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
      {Array.isReadonlyArrayNonEmpty(preview.unmapped) && (
        <details>
          <summary>
            {count(preview.unmapped.length, "name")} this guide doesn&apos;t
            know
          </summary>
          <p>{Array.join(preview.unmapped, ", ")}</p>
        </details>
      )}
      <div className="buttons">
        <button
          className="button green"
          disabled={!canSave}
          onClick={() => {
            send(Import.Message.ConfirmedImport());
          }}
          type="button"
        >
          {isSaving ? "Saving…" : "Save changes"}
        </button>
        <button
          className="button red"
          disabled={isSaving}
          onClick={() => {
            send(Import.Message.CancelledImport());
          }}
          type="button"
        >
          Cancel
        </button>
      </div>
    </section>
  );
};
