import { useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option } from "effect";
import { AsyncResult } from "effect/reactivity";

import type { Catalog, Planner } from "#contracts";

import {
  accountAtom,
  catalogAtom,
  configureProfileAtom,
  importAtom,
  isWaitingAtom,
  liveProgressAtom,
  saveFileAtom,
  sessionAtom,
  signOutAtom,
} from "./connection/index.ts";
import {
  Excluded,
  Import,
  Lookup,
  Pending,
  Question,
  Session,
  Step,
} from "./state/index.ts";

const nameOf = (catalog: Catalog.Catalog, id: string) =>
  Option.match(Lookup.findEntity(catalog, id), {
    onNone: () => id,
    onSome: Lookup.nameOf,
  });

const ImportSave = () => {
  const state = useAtomValue(importAtom);
  const send = useAtomSet(importAtom);
  const chooseFile = useAtomSet(saveFileAtom);

  return (
    <section aria-label="Import progress">
      <label>
        Save file
        <input
          onChange={({ currentTarget }) => {
            chooseFile(Option.fromNullishOr(currentTarget.files?.[0]));
            send(Import.Message.RequestedImport({ source: "save" }));
          }}
          type="file"
        />
      </label>
      {Import.Import.$is("Reviewing")(state) && (
        <button
          disabled={!Import.hasChanges(state)}
          onClick={() => {
            send(Import.Message.ConfirmedImport());
          }}
          type="button"
        >
          Save changes
        </button>
      )}
      {Import.Import.$is("Applied")(state) && <p>Progress imported.</p>}
      {Import.Import.$is("Failed")(state) && <p role="alert">{state.reason}</p>}
    </section>
  );
};

const Goal = ({ isHidden, objective }: Pending.PendingGoal) => {
  const content = (
    <>
      {Lookup.nameOf(objective)}
      {Array.map(objective.verification.gaps, (gap) => (
        <p key={gap}>Not confirmed: {gap}</p>
      ))}
    </>
  );

  return (
    <li>
      {isHidden ? (
        <details>
          <summary>Hidden secret</summary>
          {content}
        </details>
      ) : (
        content
      )}
    </li>
  );
};

interface PlanProps {
  readonly catalog: Catalog.Catalog;
  readonly plan: Planner.Plan;
}

const Goals = ({
  catalog,
  ids,
  plan,
  title,
}: PlanProps & {
  readonly ids: readonly string[];
  readonly title: string;
}) => {
  const goals = Array.getSomes(
    Array.map(ids, (id) => Pending.findPendingGoal(catalog, plan, id))
  );

  const steps = Array.getSomes(Array.map(ids, (id) => Step.find(catalog, id)));

  return (
    Array.isReadonlyArrayNonEmpty([...goals, ...steps]) && (
      <section aria-label={title}>
        <h3>{title}</h3>
        <ul>
          {Array.map(goals, (goal) => (
            <Goal key={goal.objective.id} {...goal} />
          ))}
          {Array.map(steps, (step) => (
            <li key={step.id}>{Step.textOf(step)}</li>
          ))}
        </ul>
      </section>
    )
  );
};

const runNotices: Readonly<Record<Planner.Run["kind"], string | null>> = {
  complete: null,
  luck: "This run depends on luck: you may get nothing.",
  partial:
    "This run tries goals with something unconfirmed: they may not be completed.",
  progress:
    "This run completes no goals: it brings the cumulative ones closer.",
};

const RunView = ({
  catalog,
  plan,
  run,
}: PlanProps & { readonly run: Planner.Run }) => {
  const notice = runNotices[run.kind];

  return (
    <section aria-label="Next run">
      <h2>
        {nameOf(catalog, run.character)} in {nameOf(catalog, run.stage)}
      </h2>
      {notice !== null && <p role="note">{notice}</p>}
      <Goals
        catalog={catalog}
        ids={Array.map(run.goals, ({ id }) => id)}
        plan={plan}
        title="Goals"
      />
      <Goals
        catalog={catalog}
        ids={Array.map(run.extras, ({ id }) => id)}
        plan={plan}
        title="Extras, no guarantee"
      />
    </section>
  );
};

const QuestionCard = ({
  fact,
  text,
}: {
  readonly fact: string;
  readonly text: string;
}) => {
  const send = useAtomSet(sessionAtom);

  return (
    <section aria-label="Question">
      <p>{text}</p>
      <button
        onClick={() => {
          send(Session.Message.AnsweredQuestion({ factId: fact, owned: true }));
        }}
        type="button"
      >
        Yes
      </button>
      <button
        onClick={() => {
          send(
            Session.Message.AnsweredQuestion({ factId: fact, owned: false })
          );
        }}
        type="button"
      >
        No
      </button>
      <button
        onClick={() => {
          send(Session.Message.SkippedQuestion({ factId: fact }));
        }}
        type="button"
      >
        I don&apos;t know
      </button>
    </section>
  );
};

const PlanView = ({ catalog, plan }: PlanProps) => {
  const unconfirmed = Pending.withGaps(catalog, plan);
  const question = Option.getOrNull(
    Option.flatMap(Option.fromNullishOr(plan.question), ({ fact }) =>
      Option.map(Question.textOf(catalog, fact), (text) => ({ fact, text }))
    )
  );

  return (
    <>
      {question !== null && <QuestionCard {...question} />}
      {plan.run === null ? (
        <p>There is no run to suggest right now.</p>
      ) : (
        <RunView catalog={catalog} plan={plan} run={plan.run} />
      )}
      <Goals
        catalog={catalog}
        ids={Array.map(plan.menu, ({ goal }) => goal)}
        plan={plan}
        title="From the menu"
      />
      <Goals
        catalog={catalog}
        ids={Array.map(unconfirmed, ({ objective }) => objective.id)}
        plan={plan}
        title={`Pending goals with something unconfirmed (${unconfirmed.length})`}
      />
      {Array.isReadonlyArrayNonEmpty(plan.excluded) && (
        <section aria-label="Outside your total">
          <h3>Outside your total</h3>
          <ul>
            {Array.map(plan.excluded, (excluded) => (
              <li key={excluded.goal}>{Excluded.textOf(catalog, excluded)}</li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
};

const NextRun = ({ catalog }: { readonly catalog: Catalog.Catalog }) => {
  const { maybePlan, maybeProgress } = useAtomValue(sessionAtom);
  const configure = useAtomSet(configureProfileAtom);

  if (Option.exists(maybeProgress, ({ setup }) => setup === null)) {
    return (
      <button
        onClick={() => {
          configure({
            dlcs: [],
            gameVersion: catalog.gameVersion,
            platform: "steam",
          });
        }}
        type="button"
      >
        I only have the base game
      </button>
    );
  }

  if (Option.isNone(maybePlan)) {
    return <p>Working out your next run…</p>;
  }

  return <PlanView catalog={catalog} plan={maybePlan.value} />;
};

const Loading = ({ text }: { readonly text: string }) => {
  const isWaiting = useAtomValue(isWaitingAtom);

  return <output>{isWaiting ? "We couldn't connect. Retrying…" : text}</output>;
};

const Guide = () => {
  const catalog = useAtomValue(catalogAtom);

  if (AsyncResult.isSuccess(catalog)) {
    return (
      <>
        <NextRun catalog={catalog.value} />
        <ImportSave />
      </>
    );
  }

  return AsyncResult.isFailure(catalog) ? (
    <p role="alert">
      We couldn&apos;t load the guide. Reload the page to try again.
    </p>
  ) : (
    <Loading text="Loading the guide…" />
  );
};

const SignedIn = () => {
  useAtomMount(liveProgressAtom);
  const signOut = useAtomSet(signOutAtom);

  return (
    <>
      <button
        onClick={() => {
          signOut();
        }}
        type="button"
      >
        Sign out
      </button>
      <Guide />
    </>
  );
};

const Content = () => {
  const account = useAtomValue(accountAtom);

  return AsyncResult.match(account, {
    onFailure: () => <p>We couldn&apos;t connect.</p>,
    onInitial: () => <Loading text="Loading…" />,
    onSuccess: ({ value }) =>
      Option.isSome(value) ? (
        <SignedIn />
      ) : (
        <a href="/api/auth/steam">Sign in with Steam</a>
      ),
  });
};

export const App = () => (
  <main>
    <h1>Vampire Survivors Guide</h1>
    <Content />
  </main>
);
