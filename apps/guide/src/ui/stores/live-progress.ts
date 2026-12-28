import { Effect, Option, Schedule, Stream } from "effect";
import { Atom } from "effect/reactivity";

import { GuideApi } from "#api";
import type { Progress } from "#api";
import { runtime, withVerdict } from "#ui/lib/client.ts";

import { accountAtom, startOverWhenSignedOut } from "./account.ts";
import { sessionAtom } from "./session-atom.ts";
import * as Session from "./session.ts";

export const emptyProgress: Progress.Progress = {
  activeRun: null,
  marks: {},
  operations: [],
  revision: 0,
  setup: null,
};

export type Connection = "Connecting" | "Live" | "Lost";

const readingAtom = Atom.keepAlive(Atom.make<Connection>("Connecting"));

const isOnlineAtom = Atom.make((get) => {
  const refresh = () => {
    get.setSelf(navigator.onLine);
  };
  window.addEventListener("online", refresh);
  window.addEventListener("offline", refresh);
  get.addFinalizer(() => {
    window.removeEventListener("online", refresh);
    window.removeEventListener("offline", refresh);
  });

  return navigator.onLine;
});

export const connectionAtom = Atom.make((get): Connection =>
  get(isOnlineAtom) ? get(readingAtom) : "Lost"
);

/** The only live read of the app: every component reads `sessionAtom` instead. */
export const liveProgressAtom = Atom.keepAlive(
  runtime.atom(
    Effect.fnUntraced(function* (get: Atom.AtomContext) {
      const client = yield* GuideApi.Client;
      const maybeProfileId = yield* get.result(accountAtom);

      if (Option.isNone(maybeProfileId)) {
        return;
      }

      yield* client.Progress.watch(maybeProfileId.value).pipe(
        Stream.runForEach(({ position, state }) =>
          Effect.sync(() => {
            get.set(readingAtom, "Live");
            get.set(
              sessionAtom,
              Session.Message.ReceivedProgress({
                progress: state ?? emptyProgress,
                version: position?.seq ?? 0,
              })
            );
          })
        ),
        withVerdict,
        startOverWhenSignedOut,
        Effect.tapError(() =>
          Effect.sync(() => {
            get.set(readingAtom, "Lost");
          })
        ),
        Effect.retry(Schedule.spaced("5 seconds"))
      );
    })
  )
);
