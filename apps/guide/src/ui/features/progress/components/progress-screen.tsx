import { Array } from "effect";

import type { Progress } from "#api";
import type { Catalog } from "#catalog";
import type { Planner } from "#planner/schema";
import { CounterPanel } from "#ui/components/counter-panel.tsx";

import * as Excluded from "../utils/excluded.ts";
import { ExcludedGoals } from "./excluded-goals.tsx";
import { GoalBrowser } from "./goal-browser.tsx";
import { History } from "./history.tsx";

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
