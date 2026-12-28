import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Option } from "effect";

import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";

export const QuestionCard = ({
  fact,
  text,
}: {
  readonly fact: string;
  readonly text: string;
}) => {
  const { maybeAnswering } = useAtomValue(sessionAtom);
  const send = useAtomSet(sessionAtom);
  const isSaving = Option.isSome(maybeAnswering);

  const answer = (owned: boolean) => {
    send(Session.Message.AnsweredQuestion({ factId: fact, owned }));
  };

  return (
    <section aria-label="Question" className="panel slate question">
      <p>{text}</p>
      <div className="buttons">
        <button
          className="button green"
          disabled={isSaving}
          onClick={() => {
            answer(true);
          }}
          type="button"
        >
          Yes
        </button>
        <button
          className="button red"
          disabled={isSaving}
          onClick={() => {
            answer(false);
          }}
          type="button"
        >
          No
        </button>
        <button
          className="button blue"
          disabled={isSaving}
          onClick={() => {
            send(Session.Message.SkippedQuestion({ factId: fact }));
          }}
          type="button"
        >
          I don&apos;t know
        </button>
      </div>
    </section>
  );
};
