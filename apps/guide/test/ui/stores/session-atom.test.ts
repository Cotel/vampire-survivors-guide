import { assert, describe, it } from "@effect/vitest";
import { Array, Effect, Option } from "effect";
import { AsyncResult, AtomRegistry } from "effect/reactivity";
import { vi } from "vitest";

import { Ids } from "#api";
import type { Catalog } from "#catalog";
import { accountAtom } from "#ui/stores/account.ts";
import { catalogAtom } from "#ui/stores/catalog.ts";
import { emptyProgress } from "#ui/stores/live-progress.ts";
import { sessionAtom } from "#ui/stores/session-atom.ts";
import * as Session from "#ui/stores/session.ts";

const catalog: Catalog.Catalog = {
  bindings: [],
  builds: [],
  catalogVersion: "test",
  entities: [],
  gameVersion: "test",
  gaps: [],
  objectives: [],
  packs: [],
  platform: "steam",
  ratings: [],
  recipes: [],
  schemaVersion: 1,
  sources: [],
};

const makeWorkers = () => {
  const workers: FakeWorker[] = [];

  class FakeWorker extends EventTarget {
    readonly sent: { readonly type: string }[] = [];
    isTerminated = false;

    constructor() {
      super();
      workers.push(this);
    }

    postMessage(message: { readonly type: string }) {
      this.sent.push(message);
    }

    terminate() {
      this.isTerminated = true;
    }
  }

  return { FakeWorker, workers };
};

describe("motor de la sesión", () => {
  it.effect("volver a intentarlo arranca otro worker si el anterior cayó", () =>
    Effect.gen(function* () {
      const { FakeWorker, workers } = makeWorkers();
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          vi.stubGlobal("Worker", FakeWorker);
          vi.stubGlobal("window", {
            location: { origin: "http://127.0.0.1:1" },
          });
        }),
        () =>
          Effect.sync(() => {
            vi.unstubAllGlobals();
          })
      );
      const registry = yield* Effect.acquireRelease(
        Effect.sync(() =>
          AtomRegistry.make({
            initialValues: [
              [
                accountAtom,
                AsyncResult.success(
                  Option.some(Ids.ProfileId.make("00000000000000000"))
                ),
              ],
              [catalogAtom, AsyncResult.success(catalog)],
            ],
          })
        ),
        (resource) =>
          Effect.sync(() => {
            resource.dispose();
          })
      );
      const sentPlans = () =>
        Array.map(workers, ({ sent }) =>
          Array.filter(sent, ({ type }) => type === "plan")
        );

      registry.set(
        sessionAtom,
        Session.Message.ReceivedProgress({
          progress: {
            ...emptyProgress,
            setup: { dlcs: [], gameVersion: "1.14", platform: "steam" },
          },
          version: 1,
        })
      );
      yield* Effect.promise(async () => {
        await vi.waitFor(() => {
          assert.lengthOf(sentPlans()[0] ?? [], 1);
        });
      });
      workers[0]?.dispatchEvent(new Event("error"));
      yield* Effect.promise(async () => {
        await vi.waitFor(() => {
          assert.isTrue(
            Session.Planning.$is("Failed")(registry.get(sessionAtom).planning)
          );
        });
      });

      registry.set(sessionAtom, Session.Message.RequestedPlanAgain());
      yield* Effect.promise(async () => {
        await vi.waitFor(() => {
          assert.lengthOf(workers, 2);
          assert.lengthOf(sentPlans()[1] ?? [], 1);
        });
      });

      assert.isTrue(workers[0]?.isTerminated);
      assert.isTrue(
        Session.Planning.$is("Calculating")(registry.get(sessionAtom).planning)
      );
    })
  );
});
