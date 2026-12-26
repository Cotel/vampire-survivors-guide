import { Array } from "effect";

import type { Catalog, Planner, Progress } from "#contracts";

import { Excluded } from "../state/index.ts";
import { CounterPanel } from "./Counters.tsx";
import { ExcludedGoals, GoalBrowser } from "./GoalBrowser.tsx";
import { History } from "./History.tsx";

export const ProgressScreen = ({
  catalog,
  plan,
  progress,
}: {
  readonly catalog: Catalog.Catalog;
  readonly plan: Planner.Plan;
  readonly progress: Progress.Progress;
}) => (
  <div className="columns">
    <div className="main-column">
      <GoalBrowser catalog={catalog} plan={plan} progress={progress} />
    </div>
    <div className="side-column first">
      <CounterPanel progress={plan.progress} />
      <ExcludedGoals
        catalog={catalog}
        texts={Array.map(plan.excluded, (excluded) =>
          Excluded.textOf(catalog, excluded)
        )}
      />
      <History operations={progress.operations} />
    </div>
  </div>
);
