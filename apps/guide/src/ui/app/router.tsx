import { useAtomValue } from "@effect/atom-react";
import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";

import type { Catalog } from "#contracts";
import { ImportScreen } from "#ui/features/import/components/import-screen.tsx";
import { SetupFailure } from "#ui/features/profile/components/setup.tsx";
import { ProgressScreen } from "#ui/features/progress/components/progress-screen.tsx";
import { catalogAtom } from "#ui/stores/catalog.ts";
import { sessionAtom } from "#ui/stores/session-atom.ts";

import { Loading } from "./components/loading.tsx";
import { PlanStatus } from "./components/plan-status.tsx";
import { ProfileRoute } from "./routes/profile.tsx";
import { RunRoute } from "./routes/run.tsx";
import * as View from "./stores/view.ts";

const Screen = ({ catalog }: { readonly catalog: Catalog.Catalog }) => {
  const view = useAtomValue(View.viewAtom);
  const { maybePlan, maybeProgress } = useAtomValue(sessionAtom);
  const progress = Option.getOrNull(maybeProgress);
  const plan = Option.getOrNull(maybePlan);

  if (progress === null) {
    return <Loading text="Loading your progress…" />;
  }

  if (view === "Import") {
    return (
      <>
        <ImportScreen catalog={catalog} />
        <SetupFailure setup={progress.setup} />
      </>
    );
  }

  if (view === "Profile" || progress.setup === null) {
    return <ProfileRoute catalog={catalog} setup={progress.setup} />;
  }

  return (
    <>
      {view === "Run" && <RunRoute catalog={catalog} progress={progress} />}
      {view === "Progress" && plan === null && <PlanStatus />}
      {view === "Progress" && plan !== null && (
        <ProgressScreen catalog={catalog} plan={plan} progress={progress} />
      )}
      <SetupFailure setup={progress.setup} />
    </>
  );
};

/** The screen the address asks for, once the catalog is here. */
export const Router = () => {
  const catalog = useAtomValue(catalogAtom);

  if (AsyncResult.isSuccess(catalog)) {
    return <Screen catalog={catalog.value} />;
  }

  return AsyncResult.isFailure(catalog) ? (
    <p className="panel red notice" role="alert">
      We couldn&apos;t load the guide. Reload the page to try again.
    </p>
  ) : (
    <Loading text="Loading the guide…" />
  );
};
