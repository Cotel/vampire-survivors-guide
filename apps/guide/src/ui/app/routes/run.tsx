import { useAtomValue } from "@effect/atom-react";
import { Option } from "effect";

import type { Progress } from "#api";
import type { Catalog } from "#catalog";
import { ActiveRun } from "#ui/features/runs/components/active-run.tsx";
import { Closing } from "#ui/features/runs/components/closing.tsx";
import { DiscardingRun } from "#ui/features/runs/components/discarding-run.tsx";
import { NextRun } from "#ui/features/runs/components/next-run.tsx";
import { UnreadableRun } from "#ui/features/runs/components/unreadable-run.tsx";
import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";

import { PlanStatus } from "../components/plan-status.tsx";

export const RunRoute = ({
  catalog,
  progress,
}: {
  readonly catalog: Catalog.Catalog;
  readonly progress: Progress.Progress;
}) => {
  const session = useAtomValue(sessionAtom);
  const active = Option.getOrNull(Session.activeRun(session));
  const plan = Option.getOrNull(session.maybePlan);
  const dlcs = progress.setup?.dlcs ?? [];

  if (
    Option.exists(
      Session.pendingEnding(session),
      Session.RunAction.$is("Discard")
    )
  ) {
    return <DiscardingRun />;
  }

  if (Option.isSome(Session.unreadableRunId(session))) {
    return <UnreadableRun />;
  }

  if (active !== null) {
    return Session.RunPhase.$is("Closing")(session.phase) ? (
      <Closing catalog={catalog} closing={session.phase} guide={active.guide} />
    ) : (
      <ActiveRun catalog={catalog} dlcs={dlcs} guide={active.guide} />
    );
  }

  return (
    <>
      <PlanStatus />
      {plan !== null && <NextRun catalog={catalog} dlcs={dlcs} plan={plan} />}
    </>
  );
};
