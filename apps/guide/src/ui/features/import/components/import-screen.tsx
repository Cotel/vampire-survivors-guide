import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Option } from "effect";

import type { Catalog } from "#contracts";

import { importAtom, saveFileAtom } from "../stores/import-atom.ts";
import * as Import from "../stores/import.ts";
import { sourceNames } from "../utils/source-names.ts";
import { Review } from "./review.tsx";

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
