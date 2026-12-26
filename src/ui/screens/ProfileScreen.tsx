import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import { useState } from "react";

import type { Catalog, Progress } from "#contracts";

import {
  configureProfileAtom,
  importAtom,
  sentSetupAtom,
  signOutAtom,
} from "../connection/index.ts";
import { View } from "../navigation/index.ts";
import { Import } from "../state/index.ts";

const SETUP_FAILED =
  "We couldn't save your DLCs. Your choice is still here: try again.";

interface ProfileProps {
  readonly catalog: Catalog.Catalog;
  readonly setup: Progress.Setup | null;
}

const sameIds = (one: readonly string[], other: readonly string[]): boolean =>
  one.length === other.length && Array.every(one, (id) => other.includes(id));

/** The live copy may show it even when the answer to the request was lost. */
const isSavedAs = (
  setup: Progress.Setup | null,
  dlcs: readonly string[]
): boolean => setup !== null && sameIds(setup.dlcs, dlcs);

/** Which game the player has: it decides what 100% means for them. */
const Setup = ({ catalog, setup }: ProfileProps) => {
  const configure = useAtomSet(configureProfileAtom);
  const configuring = useAtomValue(configureProfileAtom);
  const startImport = useAtomSet(importAtom);
  const sent = Option.getOrNull(useAtomValue(sentSetupAtom))?.setup ?? null;
  const [dlcs, setDlcs] = useState<readonly Catalog.PackId[]>(
    (sent ?? setup)?.dlcs ?? []
  );
  const [isSent, setIsSent] = useState(false);
  const isSaved = isSavedAs(setup, dlcs);
  const hasFailed =
    AsyncResult.isFailure(configuring) &&
    !configuring.waiting &&
    sent !== null &&
    sameIds(sent.dlcs, dlcs) &&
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
            // Decision 13: the first time, what Steam knows comes in by itself.
            startImport(Import.Message.RequestedImport({ source: "steam" }));
            View.open("Import");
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
export const SetupFailure = ({ setup }: Pick<ProfileProps, "setup">) => {
  const configure = useAtomSet(configureProfileAtom);
  const configuring = useAtomValue(configureProfileAtom);
  const sent = Option.getOrNull(useAtomValue(sentSetupAtom));

  return (
    AsyncResult.isFailure(configuring) &&
    sent !== null &&
    !isSavedAs(setup, sent.setup.dlcs) && (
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

export const ProfileScreen = ({ catalog, setup }: ProfileProps) => {
  const signOut = useAtomSet(signOutAtom);

  return (
    <div className="narrow">
      <Setup catalog={catalog} setup={setup} />
      <button
        className="button red"
        onClick={() => {
          signOut();
        }}
        type="button"
      >
        Sign out
      </button>
    </div>
  );
};
