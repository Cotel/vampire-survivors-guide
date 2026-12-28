import { Array, Effect, Layer, Option, Semaphore } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

import { GuideApi, observe, remainingOf } from "#api";
import type { Planner } from "#planner/schema";
import { freshId, resend, runtime } from "#ui/lib/client.ts";
import * as Failure from "#ui/lib/failure.ts";
import { PlannerClient } from "#ui/lib/planning/planner-client.ts";
import { PlannerWorker } from "#ui/lib/planning/planner-worker.ts";
import { makeProgram } from "#ui/lib/program.ts";

import { accountAtom, startOverWhenSignedOut } from "./account.ts";
import { catalogAtom } from "./catalog.ts";
import { makeDelivery } from "./delivery.ts";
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

/** The planner only answers the last one who asks: here everyone gets an answer. */
const calculations = Semaphore.makeUnsafe(1);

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
        const makePlan = Effect.fnUntraced(function* (
          request: Planner.PlanRequest
        ) {
          const catalog = yield* get.result(catalogAtom);
          const { maybeProgress } = registry.get(sessionAtom);
          const counters = Option.getOrUndefined(maybeProgress)?.counters;
          const planner = yield* AtomRegistry.getResult(registry, plannerAtom, {
            suspendOnWaiting: true,
          });

          return yield* planner.plan({
            ...request,
            remaining: remainingOf(counters, catalog),
          });
        });
        const deliver = makeDelivery({
          client,
          onDelay: (delay) =>
            dispatch(Session.Message.DelayedIntention({ delay })),
          onReplan: (replanned) =>
            dispatch(Session.Message.ReplannedIntention(replanned)),
          plan: (inProgress) =>
            Effect.gen(function* () {
              const session = registry.get(sessionAtom);
              const progress = yield* Effect.fromOption(session.maybeProgress);

              return yield* makePlan({
                ...Session.planRequest(session, progress),
                inProgress,
              });
            }).pipe(calculations.withPermits(1)),
          profileId,
          readSession: Effect.sync(() => registry.get(sessionAtom)),
        });

        yield* Session.Command.$match(command, {
          CalculatePlan: ({ request, requestId }) =>
            makePlan(request).pipe(
              Effect.flatMap((plan) =>
                dispatch(Session.Message.ReceivedPlan({ plan, requestId }))
              ),
              Effect.catch(() =>
                dispatch(
                  Session.Message.FailedPlan({
                    reason: Failure.planning,
                    requestId,
                  })
                )
              ),
              Effect.when(
                Effect.sync(() =>
                  Session.isLatest(registry.get(sessionAtom), requestId)
                )
              ),
              calculations.withPermits(1)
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
          SendIntention: (intention) =>
            deliver(intention).pipe(
              startOverWhenSignedOut,
              Effect.match({
                onFailure: (error) =>
                  Session.Message.FailedIntention({
                    id: intention.id,
                    reason: Failure.textOfLost(error, intention.action._tag),
                  }),
                onSuccess: (version) =>
                  Session.Message.SucceededIntention({
                    id: intention.id,
                    version,
                  }),
              }),
              Effect.flatMap(dispatch),
              // Dropped with an earlier one, which the server refused.
              Effect.when(
                Effect.sync(() =>
                  Session.isPending(registry.get(sessionAtom), intention.id)
                )
              ),
              runActions.withPermits(1)
            ),
        });
      }),
      { concurrent: true }
    )
  );
