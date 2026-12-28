import { useAtomMount, useAtomValue } from "@effect/atom-react";
import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";

import { SignIn } from "#ui/features/auth/components/sign-in.tsx";
import { accountAtom } from "#ui/stores/account.ts";
import { liveProgressAtom } from "#ui/stores/live-progress.ts";

import { Header } from "./components/header.tsx";
import { Loading } from "./components/loading.tsx";
import {
  FailureNotice,
  SavingNotice,
  UnsavedNotice,
} from "./components/notices.tsx";
import { Router } from "./router.tsx";
import { leavingAtom } from "./stores/unsaved.ts";

const SignedIn = () => {
  useAtomMount(liveProgressAtom);
  useAtomMount(leavingAtom);

  return (
    <>
      <Header />
      <main>
        <SavingNotice />
        <FailureNotice />
        <Router />
        <UnsavedNotice />
      </main>
    </>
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
