import { useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option } from "effect";
import { AsyncResult } from "effect/reactivity";

import type { Catalog, Progress } from "#contracts";
import { signInFailureAtom } from "#ui/features/auth/stores/sign-in-failure.ts";
import { ImportScreen } from "#ui/features/import/components/import-screen.tsx";
import {
  ProfileScreen,
  SetupFailure,
} from "#ui/features/profile/components/profile-screen.tsx";
import { ProgressScreen } from "#ui/features/progress/components/progress-screen.tsx";
import {
  ActiveRun,
  UnreadableRun,
} from "#ui/features/runs/components/active-run.tsx";
import { Closing } from "#ui/features/runs/components/closing.tsx";
import { NextRun } from "#ui/features/runs/components/next-run.tsx";
import { isWaitingAtom } from "#ui/lib/client.ts";
import { accountAtom } from "#ui/stores/account.ts";
import { catalogAtom } from "#ui/stores/catalog.ts";
import { liveProgressAtom, sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";

import { FailureNotice, SavingNotice } from "./components/notices.tsx";
import * as View from "./stores/view.ts";

const Loading = ({ text }: { readonly text: string }) => {
  const isWaiting = useAtomValue(isWaitingAtom);

  return (
    <output className="status">
      {isWaiting ? "We couldn't connect. Retrying…" : text}
    </output>
  );
};

const Header = () => {
  const view = useAtomValue(View.viewAtom);
  const { maybePlan } = useAtomValue(sessionAtom);

  return (
    <header>
      {/* Always takes its room: if it came later, it would push what is being tapped. */}
      <p className="count" data-ready={Option.isSome(maybePlan)}>
        <img alt="" height={30} src="/art/chest.png" width={32} />
        {Option.match(maybePlan, {
          onNone: () => "0/0",
          onSome: ({ progress: { unique } }) =>
            `${unique.done}/${unique.total}`,
        })}
      </p>
      <nav aria-label="Sections">
        {Array.map(View.places, (place) => (
          <a
            aria-current={place.view === view ? "page" : undefined}
            className="button blue"
            href={place.address}
            key={place.view}
          >
            {place.title}
          </a>
        ))}
      </nav>
    </header>
  );
};

interface WithCatalog {
  readonly catalog: Catalog.Catalog;
}

const PlanStatus = () => {
  const { planning } = useAtomValue(sessionAtom);
  const send = useAtomSet(sessionAtom);

  if (Session.Planning.$is("Calculating")(planning)) {
    return <output className="status">Working out your next run…</output>;
  }

  return (
    Session.Planning.$is("Failed")(planning) && (
      <div className="panel red notice" role="alert">
        <p>{planning.reason}</p>
        <button
          className="button blue"
          onClick={() => {
            send(Session.Message.RequestedPlanAgain());
          }}
          type="button"
        >
          Try again
        </button>
      </div>
    )
  );
};

const RunScreen = ({
  catalog,
  progress,
}: WithCatalog & { readonly progress: Progress.Progress }) => {
  const session = useAtomValue(sessionAtom);
  const active = Option.getOrNull(Session.activeRun(session));
  const plan = Option.getOrNull(session.maybePlan);
  const dlcs = progress.setup?.dlcs ?? [];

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

const Screen = ({ catalog }: WithCatalog) => {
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
    return <ProfileScreen catalog={catalog} setup={progress.setup} />;
  }

  return (
    <>
      {view === "Run" && <RunScreen catalog={catalog} progress={progress} />}
      {view === "Progress" && plan === null && <PlanStatus />}
      {view === "Progress" && plan !== null && (
        <ProgressScreen catalog={catalog} plan={plan} progress={progress} />
      )}
      <SetupFailure setup={progress.setup} />
    </>
  );
};

const Guide = () => {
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

const SignedIn = () => {
  useAtomMount(liveProgressAtom);

  return (
    <>
      <Header />
      <main>
        <SavingNotice />
        <FailureNotice />
        <Guide />
      </main>
    </>
  );
};

const SignIn = () => {
  const failure = Option.getOrNull(useAtomValue(signInFailureAtom));

  return (
    <main className="welcome">
      <section className="panel slate sheet">
        <h1>Vampire Survivors Guide</h1>
        <p>
          Which run to play next, with which character, stage and weapons, to
          reach 100%.
        </p>
        {failure !== null && <p role="alert">{failure}</p>}
        <a className="button green big" href="/api/auth/steam">
          Sign in with Steam
        </a>
        <p className="hint">
          Your progress is private. Fan-made guide, not affiliated with poncle.
        </p>
      </section>
    </main>
  );
};

export const App = () => {
  const account = useAtomValue(accountAtom);

  if (AsyncResult.isSuccess(account)) {
    return Option.isSome(account.value) ? <SignedIn /> : <SignIn />;
  }

  return (
    <main>
      {AsyncResult.isFailure(account) ? (
        <p role="alert">We couldn&apos;t connect. Reload the page.</p>
      ) : (
        <Loading text="Loading…" />
      )}
    </main>
  );
};
