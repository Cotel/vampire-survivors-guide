import { Array, Effect, Layer, Option, Semaphore } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

import { GuideApi, observe, remainingOf } from "#api";
import type { Ids } from "#contracts";
import { freshId, resend, runtime } from "#ui/lib/client.ts";
import * as Failure from "#ui/lib/failure.ts";
import { PlannerClient } from "#ui/lib/planning/planner-client.ts";
import { PlannerWorker } from "#ui/lib/planning/planner-worker.ts";
import { makeProgram } from "#ui/lib/program.ts";

import { accountAtom, startOverWhenSignedOut } from "./account.ts";
import { catalogAtom } from "./catalog.ts";
import * as Guide from "./guide.ts";
import * as Session from "./session.ts";

export const sessionAtom = makeProgram({
  initial: Session.initial,
  run: () => sessionCommandAtom,
  update: Session.update,
});

const plannerRuntime = Atom.runtime((get) =>
  Layer.unwrap(Effect.map(get.result(catalogAtom), PlannerClient.layer)).pipe(
    Layer.provide(PlannerWorker.layerBrowser)
  )
);

const plannerAtom = Atom.keepAlive(
  plannerRuntime.atom(Effect.service(PlannerClient))
);

/** One at a time and in order: an older guide must never replace a newer one. */
const runActions = Semaphore.makeUnsafe(1);

const findProfileId = Effect.fnUntraced(function* (get: Atom.FnContext) {
  const maybeProfileId = yield* get.result(accountAtom);

  return yield* Effect.fromOption(maybeProfileId);
});

const sessionCommandAtom: Atom.Writable<unknown, Session.Command> =
  Atom.keepAlive(
    runtime.fn<Session.Command>()(
      Effect.fnUntraced(function* (command, get) {
        const client = yield* GuideApi.Client;
        const profileId = yield* findProfileId(get);
        const commandId = yield* freshId;
        // `get.set` does nothing once a newer command starts: its answer would be lost.
        const { registry } = get;
        const dispatch = (message: Session.Message) =>
          Effect.sync(() => {
            registry.set(sessionAtom, message);
          });
        const settle =
          ({
            action,
            runId,
          }: {
            readonly action: Session.RunAction;
            readonly runId: Ids.RunId;
          }) =>
          <Success, Error extends Failure.Tagged, Requirements>(
            effect: Effect.Effect<Success, Error, Requirements>
          ) =>
            effect.pipe(
              resend,
              runActions.withPermits(1),
              startOverWhenSignedOut,
              Effect.matchEffect({
                onFailure: (error) =>
                  dispatch(
                    Session.Message.FailedRunAction({
                      action,
                      reason: Failure.textOf(error),
                      runId,
                    })
                  ),
                onSuccess: () =>
                  dispatch(
                    Session.Message.SucceededRunAction({ action, runId })
                  ),
              })
            );

        yield* Session.Command.$match(command, {
          CalculatePlan: ({ request, requestId }) =>
            Effect.gen(function* () {
              const catalog = yield* get.result(catalogAtom);
              const { maybeProgress } = get(sessionAtom);
              const counters = Option.getOrUndefined(maybeProgress)?.counters;
              const planner = yield* AtomRegistry.getResult(
                registry,
                plannerAtom,
                { suspendOnWaiting: true }
              );
              const plan = yield* planner.plan({
                ...request,
                remaining: remainingOf(counters, catalog),
              });
              yield* dispatch(
                Session.Message.ReceivedPlan({ plan, requestId })
              );
            }).pipe(
              // The session ignores the failure of a superseded request.
              Effect.catch(() =>
                dispatch(
                  Session.Message.FailedPlan({
                    reason: Failure.planning,
                    requestId,
                  })
                )
              )
            ),
          DetectAchievements: () =>
            Effect.gen(function* () {
              const catalog = yield* get.result(catalogAtom);
              const achievements = yield* client.SteamAchievements({
                profileId,
              });
              const { present } = observe(
                { achievements, source: "steam" },
                catalog.bindings
              );
              yield* dispatch(
                Session.Message.DetectedAchievements({ entryIds: present })
              );
              // It only helps to fill in the result: without it nothing is lost.
            }).pipe(startOverWhenSignedOut, Effect.ignore),
          DiscardRun: ({ runId }) =>
            client
              .DiscardRun({ profileId, runId }, { commandId })
              .pipe(settle({ action: "Discard", runId })),
          FinishRun: ({ achieved, findings, runId }) =>
            client
              .FinishRun(
                { achieved, findings, profileId, runId },
                { commandId }
              )
              .pipe(settle({ action: "Finish", runId })),
          MarkEntries: ({ entryIds, status }) =>
            client
              .MarkEntries(
                {
                  marks: Array.map(entryIds, (entryId) => ({
                    entryId,
                    status,
                  })),
                  profileId,
                },
                { commandId }
              )
              .pipe(
                resend,
                startOverWhenSignedOut,
                Effect.catch((error) =>
                  dispatch(
                    Session.Message.FailedAnswer({
                      reason: Failure.textOf(error),
                    })
                  )
                )
              ),
          SaveGuide: ({ guide, runId }) =>
            client
              .AdaptRun(
                { guide, objectives: Guide.goalIds(guide), profileId, runId },
                { commandId, consistency: "strong" }
              )
              .pipe(settle({ action: "Save", runId })),
          StartRun: ({ guide, runId }) =>
            client
              .StartRun(
                { guide, objectives: Guide.goalIds(guide), profileId, runId },
                { commandId, consistency: "strong" }
              )
              .pipe(settle({ action: "Start", runId })),
        });
      }),
      { concurrent: true }
    )
  );
