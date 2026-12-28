import { useAtomSet } from "@effect/atom-react";
import { useState } from "react";

import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";

const LONGEST_RUN = 99;

/** "Can't get this": asks for the game's clock, so only what is left is changed. */
export const ReportImpossible = ({
  id,
  name,
}: {
  readonly id: string;
  readonly name: string;
}) => {
  const send = useAtomSet(sessionAtom);
  const [isOpen, setIsOpen] = useState(false);
  const [minute, setMinute] = useState("");

  if (!isOpen) {
    return (
      <button
        aria-label={`I can't get this: ${name}`}
        className="link"
        onClick={() => {
          setIsOpen(true);
        }}
        type="button"
      >
        I can&apos;t get this
      </button>
    );
  }

  return (
    <form
      className="impossible"
      onSubmit={(event) => {
        event.preventDefault();
        setIsOpen(false);
        send(
          Session.Message.ReportedImpossible({ id, minute: Number(minute) })
        );
      }}
    >
      <label>
        Minute on the game&apos;s clock
        <input
          inputMode="numeric"
          max={LONGEST_RUN}
          min={0}
          onChange={({ currentTarget }) => {
            setMinute(currentTarget.value);
          }}
          required
          type="number"
          value={minute}
        />
      </label>
      <div className="buttons">
        <button className="button green compact" type="submit">
          Change the rest of the run
        </button>
        <button
          className="button blue compact"
          onClick={() => {
            setIsOpen(false);
          }}
          type="button"
        >
          Cancel
        </button>
      </div>
    </form>
  );
};
