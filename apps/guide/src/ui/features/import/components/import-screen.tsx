import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option } from "effect";
import type { Data } from "effect";

import type { Catalog, Progress } from "#contracts";
import * as Reason from "#ui/features/runs/utils/reason.ts";
import * as Lookup from "#ui/utils/lookup.ts";

import { importAtom, saveFileAtom } from "../stores/import-atom.ts";
import * as Import from "../stores/import.ts";

const sourceNames: Readonly<Record<Progress.ImportSource, string>> = {
  save: "your save file",
  steam: "Steam",
};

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

const Review = ({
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
            {Reason.count(preview.additions.length, "new entry", "new entries")}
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
            {Reason.count(preview.unmapped.length, "name")} this guide
            doesn&apos;t know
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

const Outcome = ({ catalog }: { readonly catalog: Catalog.Catalog }) => {
  const state = useAtomValue(importAtom);

  if (Import.Import.$is("Reading")(state)) {
    return (
      <output className="status">Reading {sourceNames[state.source]}…</output>
    );
  }

  if (Import.Import.$is("Failed")(state)) {
    return (
      <p className="panel red notice" role="alert">
        {state.reason}
      </p>
    );
  }

  if (Import.Import.$is("Applied")(state)) {
    return (
      <div className="panel slate sheet">
        <p>Progress imported.</p>
        <a className="button green" href="#run">
          See your next run
        </a>
      </div>
    );
  }

  return (
    !Import.Import.$is("Idle")(state) && (
      <Review catalog={catalog} state={state} />
    )
  );
};

export const ImportScreen = ({
  catalog,
}: {
  readonly catalog: Catalog.Catalog;
}) => {
  const state = useAtomValue(importAtom);
  const send = useAtomSet(importAtom);
  const chooseFile = useAtomSet(saveFileAtom);
  const isBusy =
    Import.Import.$is("Reading")(state) || Import.Import.$is("Applying")(state);

  return (
    <div className="narrow">
      <section aria-label="Import progress" className="panel grey">
        <h1>Import progress</h1>
        <p>You will see every difference before anything is saved.</p>
        <button
          className="button blue"
          disabled={isBusy}
          onClick={() => {
            send(Import.Message.RequestedImport({ source: "steam" }));
          }}
          type="button"
        >
          Update from Steam
        </button>
        <p>
          Steam only knows your achievements. A copy of your save also has the
          collection, the secrets and your totals.
        </p>
        <label className="field">
          Save file
          <input
            disabled={isBusy}
            onChange={({ currentTarget }) => {
              chooseFile(Option.fromNullishOr(currentTarget.files?.[0]));
              send(Import.Message.RequestedImport({ source: "save" }));
            }}
            type="file"
          />
        </label>
        <p className="hint">
          The file is read in your browser and never uploaded.
        </p>
      </section>
      <Outcome catalog={catalog} />
    </div>
  );
};
