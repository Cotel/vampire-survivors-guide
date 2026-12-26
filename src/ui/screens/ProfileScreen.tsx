import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array } from "effect";
import { AsyncResult } from "effect/reactivity";
import { useState } from "react";

import type { Catalog, Progress } from "#contracts";

import {
  configureProfileAtom,
  importAtom,
  signOutAtom,
} from "../connection/index.ts";
import { View } from "../navigation/index.ts";
import { Import } from "../state/index.ts";

interface ProfileProps {
  readonly catalog: Catalog.Catalog;
  readonly setup: Progress.Setup | null;
}

const sameIds = (one: readonly string[], other: readonly string[]): boolean =>
  one.length === other.length && Array.every(one, (id) => other.includes(id));

/** Which game the player has: it decides what 100% means for them. */
const Setup = ({ catalog, setup }: ProfileProps) => {
  const configure = useAtomSet(configureProfileAtom);
  const configuring = useAtomValue(configureProfileAtom);
  const startImport = useAtomSet(importAtom);
  const [dlcs, setDlcs] = useState<readonly Catalog.PackId[]>(
    setup?.dlcs ?? []
  );
  const [isSent, setIsSent] = useState(false);
  const isSaved = setup !== null && sameIds(setup.dlcs, dlcs);
  const hasFailed = AsyncResult.isFailure(configuring) && !configuring.waiting;
  const isSaving = isSent && !isSaved && !hasFailed;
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
      {hasFailed && isSent && (
        <p role="alert">We couldn&apos;t save it. Try again.</p>
      )}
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

          if (setup === null) {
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
