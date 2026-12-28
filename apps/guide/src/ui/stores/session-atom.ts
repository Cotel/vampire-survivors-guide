import {
  Array,
  Effect,
  identity,
  Layer,
  Option,
  Predicate,
  Semaphore,
} from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

import {
  GuideApi,
  GuideChanged,
  observe,
  remainingOf,
  RunNotActive,
} from "#api";
import type { ConsistencyTimeout, Ids } from "#api";
import {
  freshId,
  resend,
  resendUntilAnswered,
  runtime,
} from "#ui/lib/client.ts";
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

const isOnlyLate = (error: Failure.Tagged): error is ConsistencyTimeout =>
  error._tag === "ConsistencyTimeout";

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
        const send = <Error extends Failure.Tagged, Requirements>(
          effect: Effect.Effect<
            { readonly version: number },
            Error | ConsistencyTimeout,
            Requirements
          >
        ) =>
          effect.pipe(
            resendUntilAnswered(dispatch(Session.Message.DelayedRunAction())),
            // Saved: only the view that the other devices read is behind.
            Effect.catchIf(isOnlyLate, ({ version }) =>
              Effect.succeed({ version })
            ),
            startOverWhenSignedOut
          );
        const settle =
          (sent: {
            readonly action: Session.RunAction;
            readonly runId: Ids.RunId;
          }) =>
          <Error extends Failure.Tagged, Requirements>(
            effect: Effect.Effect<Session.Message, Error, Requirements>
          ) =>
            effect.pipe(
              Effect.match({
                onFailure: (error) =>
                  Session.Message.FailedRunAction({
                    ...sent,
                    reason:
                      sent.action === "Save"
                        ? `${Failure.textOf(error)} ${Failure.unsaved}`
                        : Failure.textOf(error),
                  }),
                onSuccess: identity,
              }),
              Effect.flatMap(dispatch)
            );
        const saveEdit = Effect.fnUntraced(function* ({
          edit,
          editId,
          runId,
        }: Session.PendingEdit) {
          let replaces = yield* Effect.fromOption(
            Session.savedGuide(registry.get(sessionAtom), runId),
            () => new RunNotActive()
          );
          const saveOnTop = Effect.gen(function* () {
            const saved = yield* Effect.fromOption(
              Guide.decode(replaces),
              () => new GuideChanged({ guide: replaces })
            );
            const guide = Guide.apply(saved, edit);
            // Not the id of the refused attempt: this is another guide.
            const attemptId = yield* freshId;
            const { version } = yield* client
              .AdaptRun(
                {
                  guide,
                  objectives: Guide.goalIds(guide),
                  profileId,
                  replaces,
                  runId,
                },
                { commandId: attemptId, consistency: "strong" }
              )
              .pipe(send);

            return Session.Message.SucceededEdit({
              editId,
              guide,
              runId,
              version,
            });
          });

          return yield* saveOnTop.pipe(
            Effect.tapErrorTag("GuideChanged", ({ guide }) =>
              Effect.sync(() => {
                replaces = guide;
              })
            ),
            Effect.retry({
              while: (error) =>
                Predicate.isTagged(error, "GuideChanged") &&
                Option.isSome(Guide.decode(replaces)),
            })
          );
        });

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
            client.DiscardRun({ profileId, runId }, { commandId }).pipe(
              send,
              Effect.map(({ version }) =>
                Session.Message.SucceededEnding({ runId, version })
              ),
              settle({ action: "Discard", runId }),
              runActions.withPermits(1)
            ),
          FinishRun: ({ achieved, findings, runId }) =>
            client
              .FinishRun(
                { achieved, findings, profileId, runId },
                { commandId }
              )
              .pipe(
                send,
                Effect.map(({ version }) =>
                  Session.Message.SucceededEnding({ runId, version })
                ),
                settle({ action: "Finish", runId }),
                runActions.withPermits(1)
              ),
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
          SaveEdit: (pending) =>
            saveEdit(pending).pipe(
              settle({ action: "Save", runId: pending.runId }),
              // Dropped with the one before it, which the server refused.
              Effect.when(
                Effect.sync(() =>
                  Session.isPendingEdit(
                    registry.get(sessionAtom),
                    pending.editId
                  )
                )
              ),
              runActions.withPermits(1)
            ),
          StartRun: ({ guide, runId }) =>
            client
              .StartRun(
                { guide, objectives: Guide.goalIds(guide), profileId, runId },
                { commandId, consistency: "strong" }
              )
              .pipe(
                send,
                Effect.map(({ version }) =>
                  Session.Message.SucceededStart({ runId, version })
                ),
                settle({ action: "Start", runId }),
                runActions.withPermits(1)
              ),
        });
      }),
      { concurrent: true }
    )
  );
