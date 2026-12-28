import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import { useState } from "react";

import type { Progress } from "#api";
import type { Catalog } from "#catalog";

import { configureProfileAtom, sentSetupAtom } from "../api/configure.ts";
import * as Selection from "../utils/selection.ts";

const SETUP_FAILED =
  "We couldn't confirm that your DLCs were saved. Your choice is still here: try again.";

export interface SetupProps {
  readonly catalog: Catalog.Catalog;
  /** The first time a set-up is sent, without waiting for the answer. */
  readonly onFirstSetup: () => void;
  readonly setup: Progress.Setup | null;
}

/** Which game the player has: it decides what 100% means for them. */
export const Setup = ({ catalog, onFirstSetup, setup }: SetupProps) => {
  const configure = useAtomSet(configureProfileAtom);
  const configuring = useAtomValue(configureProfileAtom);
  const sent = Option.getOrNull(useAtomValue(sentSetupAtom))?.setup ?? null;
  const [dlcs, setDlcs] = useState<readonly Catalog.PackId[]>(
    (sent ?? setup)?.dlcs ?? []
  );
  const [isSent, setIsSent] = useState(false);
  const isSaved = Selection.isSavedAs(setup, dlcs);
  const hasFailed =
    AsyncResult.isFailure(configuring) &&
    !configuring.waiting &&
    sent !== null &&
    Selection.sameIds(sent.dlcs, dlcs) &&
    !isSaved;
  const isSaving = configuring.waiting || (isSent && !isSaved && !hasFailed);
  const saveText = Array.isReadonlyArrayEmpty(dlcs)
    ? "I only have the base game"
    : "Save my DLCs";
  const packs = Array.filter(catalog.packs, ({ id }) => id !== "base");

  return (
    <section aria-label="Your game" className="panel slate sheet">
      <h1>Which DLCs do you own?</h1>
      <p>They decide what your 100% is and which runs we suggest.</p>
      <ul className="goals">
        {Array.map(packs, ({ id, name }) => (
          <li className="goal" key={id}>
            <label>
              <input
                checked={dlcs.includes(id)}
                className="tick"
                disabled={isSaving}
                onChange={() => {
                  setIsSent(false);
                  setDlcs(
                    dlcs.includes(id)
                      ? Array.filter(dlcs, (dlc) => dlc !== id)
                      : [...dlcs, id]
                  );
                }}
                type="checkbox"
              />
              <span>{name}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className="hint">
        This guide covers the Steam version, checked against game version{" "}
        {catalog.gameVersion}.
      </p>
      {hasFailed && <p role="alert">{SETUP_FAILED}</p>}
      <button
        className="button green"
        disabled={isSaving || isSaved}
        onClick={() => {
          setIsSent(true);
          configure({
            dlcs,
            gameVersion: catalog.gameVersion,
            platform: "steam",
          });

          if (setup === null && !hasFailed) {
            onFirstSetup();
          }
        }}
        type="button"
      >
        {isSaving ? "Saving…" : saveText}
      </button>
    </section>
  );
};

/** For the screens without the form: the first set-up moves on before the answer. */
export const SetupFailure = ({ setup }: Pick<SetupProps, "setup">) => {
  const configure = useAtomSet(configureProfileAtom);
  const configuring = useAtomValue(configureProfileAtom);
  const sent = Option.getOrNull(useAtomValue(sentSetupAtom));

  return (
    AsyncResult.isFailure(configuring) &&
    sent !== null &&
    !Selection.isSavedAs(setup, sent.setup.dlcs) && (
      <div className="panel red notice stuck" role="alert">
        <p>{SETUP_FAILED}</p>
        <button
          className="button blue"
          disabled={configuring.waiting}
          onClick={() => {
            configure(sent.setup);
          }}
          type="button"
        >
          {configuring.waiting ? "Saving…" : "Try again"}
        </button>
      </div>
    )
  );
};
