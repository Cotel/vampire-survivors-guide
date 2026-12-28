import { Option } from "effect";

import type { Planner } from "#planner/schema";
import { CounterPanel } from "#ui/components/counter-panel.tsx";

import * as Question from "../utils/question.ts";
import { MenuActions } from "./menu-actions.tsx";
import { QuestionCard } from "./question-card.tsx";
import { RunChoice } from "./run-choice.tsx";
import type { NextRunProps } from "./run-choice.tsx";

const NoRun = ({ plan }: { readonly plan: Planner.Plan }) => {
  if (plan.next === "complete") {
    return (
      <section aria-label="Next run" className="panel slate sheet">
        <h1>{plan.progress.certified ? "100%!" : "Nothing left to do"}</h1>
        <p>
          {plan.progress.certified
            ? "You have every goal of your game."
            : "You have every goal this guide knows. Progress says what we can't confirm yet."}
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Next run" className="panel slate sheet">
      <h1>No run right now</h1>
      <p>
        {plan.next === "blocked"
          ? "Nothing can be played with what we know. Progress says what each goal is waiting for."
          : "Do what is listed below first, and your next run will show up here."}
      </p>
    </section>
  );
};

export const NextRun = ({ catalog, dlcs, plan }: NextRunProps) => {
  const question = Option.getOrNull(
    Option.flatMap(Option.fromNullishOr(plan.question), ({ fact }) =>
      Option.map(Question.textOf(catalog, fact), (text) => ({ fact, text }))
    )
  );

  return (
    <div className="columns">
      <div className="main-column">
        {question !== null && <QuestionCard {...question} />}
        {plan.run === null ? (
          <NoRun plan={plan} />
        ) : (
          <RunChoice catalog={catalog} dlcs={dlcs} plan={plan} run={plan.run} />
        )}
      </div>
      <div className="side-column">
        <CounterPanel progress={plan.progress} />
        <MenuActions catalog={catalog} plan={plan} />
      </div>
    </div>
  );
};
