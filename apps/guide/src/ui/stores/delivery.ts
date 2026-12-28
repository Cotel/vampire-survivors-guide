import { Data, Effect, Equal, Option, Predicate } from "effect";

import { GuideChanged, RunNotActive } from "#api";
import type { ConsistencyTimeout, GuideApi, Ids } from "#api";
import type { Planner } from "#planner/schema";
import { freshId, resendUntilAnswered } from "#ui/lib/client.ts";
import type { Delay } from "#ui/lib/client.ts";
import type * as Failure from "#ui/lib/failure.ts";

import * as Guide from "./guide.ts";
import * as Session from "./session.ts";

/** Without a plan there is nothing to save, and nobody else can make it. */
class PlanningFailed extends Data.TaggedError("PlanningFailed") {}

const isOnlyLate = (error: Failure.Tagged): error is ConsistencyTimeout =>
  error._tag === "ConsistencyTimeout";

/**
 * Takes what the player did to the server, and gives the version of the profile
 * that has it. Each resend keeps its command id: it is never done twice.
 */
export const makeDelivery = <Failed, Requirements>({
  client,
  onDelay,
  onReplan,
  plan,
  profileId,
  readSession,
}: {
  readonly client: Pick<
    Effect.Success<typeof GuideApi.client>,
    "AdaptRun" | "DiscardRun" | "FinishRun" | "StartRun"
  >;
  readonly onDelay: (delay: Delay) => Effect.Effect<void>;
  readonly onReplan: (replanned: {
    readonly edit: Guide.Edit;
    readonly id: number;
  }) => Effect.Effect<void>;
  readonly plan: (
    inProgress: Planner.InProgress
  ) => Effect.Effect<Planner.Plan, Failed, Requirements>;
  readonly profileId: Ids.ProfileId;
  readonly readSession: Effect.Effect<Session.Session>;
}) => {
  const send = <Error extends Failure.Tagged, Needs>(
    effect: Effect.Effect<
      { readonly version: number },
      Error | ConsistencyTimeout,
      Needs
    >
  ) =>
    effect.pipe(
      resendUntilAnswered(onDelay),
      // Saved: only the view that the other devices read is behind.
      Effect.catchIf(isOnlyLate, ({ version }) => Effect.succeed({ version })),
      Effect.map(({ version }) => version)
    );

  /** A plan made without what another device did would undo it. */
  const replan = Effect.fnUntraced(function* (
    edit: Guide.Edit,
    { guide, id }: { readonly guide: Guide.Guide; readonly id: number }
  ) {
    if (!Guide.Edit.$is("Adapt")(edit)) {
      return edit;
    }

    const { impossibleId } = edit;
    const inProgress = Guide.toInProgress(guide, {
      impossibleId,
      minute: edit.inProgress.minute,
    });

    if (Equal.equals(inProgress, edit.inProgress)) {
      return edit;
    }

    const replanned = Guide.Edit.Adapt({
      impossibleId,
      inProgress,
      plan: yield* Effect.mapError(
        plan(inProgress),
        () => new PlanningFailed()
      ),
    });
    yield* onReplan({ edit: replanned, id });

    return replanned;
  });

  const saveEdit = Effect.fnUntraced(function* (
    edit: Guide.Edit,
    { id, runId }: Session.Intention
  ) {
    const session = yield* readSession;
    let replaces = yield* Effect.fromOption(
      Session.savedGuide(session, runId),
      () => new RunNotActive()
    );
    const saveOnTop = Effect.gen(function* () {
      const saved = yield* Effect.fromOption(
        Guide.decode(replaces),
        () => new GuideChanged({ guide: replaces })
      );
      const current = yield* replan(edit, { guide: saved, id });
      const guide = Guide.apply(saved, current);
      // Not the id of the refused attempt: this is another guide.
      const commandId = yield* freshId;

      return yield* client
        .AdaptRun(
          {
            guide,
            objectives: Guide.goalIds(guide),
            profileId,
            replaces,
            runId,
          },
          { commandId, consistency: "strong" }
        )
        .pipe(send);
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

  return Effect.fnUntraced(function* (intention: Session.Intention) {
    const { action, runId } = intention;
    const commandId = yield* freshId;

    return yield* Session.RunAction.$match(action, {
      Discard: () =>
        client.DiscardRun({ profileId, runId }, { commandId }).pipe(send),
      Edit: ({ edit }) => saveEdit(edit, intention),
      Finish: ({ achieved, findings }) =>
        client
          .FinishRun({ achieved, findings, profileId, runId }, { commandId })
          .pipe(send),
      Start: ({ guide }) =>
        client
          .StartRun(
            { guide, objectives: Guide.goalIds(guide), profileId, runId },
            { commandId, consistency: "strong" }
          )
          .pipe(send),
    });
  });
};
