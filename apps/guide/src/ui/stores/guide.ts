import { Array, Data, Option, Schema } from "effect";

import { Planner } from "#planner/schema";

/** What is saved in `activeRun.guide`, so the phone and the PC show the same run. */
export const Guide = Schema.Struct({
  version: Schema.Literal(1),
  run: Planner.Run,
  achieved: Schema.Array(Schema.String),
  held: Schema.Array(Schema.String),
  impossible: Schema.Array(Schema.String),
  postponed: Schema.Array(Schema.String),
});
export type Guide = typeof Guide.Type;

/**
 * What the player did, not the guide it left: it can be made again on a guide
 * that another device has changed.
 */
export type Edit = Data.TaggedEnum<{
  SetGoal: { readonly goal: Planner.RunGoal; readonly isAchieved: boolean };
  SetPiece: { readonly itemId: string; readonly isHeld: boolean };
  Adapt: {
    readonly impossibleId: string;
    /** The run as it was when the plan for the rest of it was made. */
    readonly inProgress: Planner.InProgress;
    readonly plan: Planner.Plan;
  };
}>;
export const Edit = Data.taggedEnum<Edit>();

export const decode = Schema.decodeUnknownOption(Guide);

export const start = (run: Planner.Run): Guide => ({
  achieved: [],
  held: Array.map(
    Array.filter(pieces(run), ({ role }) => role === "starting"),
    ({ id }) => id
  ),
  impossible: [],
  postponed: [],
  run,
  version: 1,
});

export const pieces = (run: Planner.Run): readonly Planner.Piece[] => [
  ...run.weapons,
  ...run.passives,
  ...run.arcanas,
];

export const goalIds = ({ run }: Guide): readonly string[] =>
  Array.map(run.goals, ({ id }) => id);

const without = (ids: readonly string[], id: string): readonly string[] =>
  Array.filter(ids, (current) => current !== id);

const setPresence = (
  ids: readonly string[],
  { id, isPresent }: { readonly id: string; readonly isPresent: boolean }
): readonly string[] =>
  isPresent ? Array.dedupe([...ids, id]) : without(ids, id);

export const toggleGoal = (guide: Guide, goalId: string): Option.Option<Edit> =>
  Option.map(
    Array.findFirst(guide.run.goals, ({ id }) => id === goalId),
    (goal) =>
      Edit.SetGoal({ goal, isAchieved: !guide.achieved.includes(goalId) })
  );

export const togglePiece = (guide: Guide, itemId: string): Edit =>
  Edit.SetPiece({ isHeld: !guide.held.includes(itemId), itemId });

const setGoal = (
  guide: Guide,
  { goal, isAchieved }: Data.TaggedEnum.Value<Edit, "SetGoal">
): Guide => {
  const nextGuide: Guide = {
    ...guide,
    achieved: setPresence(guide.achieved, {
      id: goal.id,
      isPresent: isAchieved,
    }),
  };

  // Another device may have left it for another run while it was being done here.
  return isAchieved && !goalIds(guide).includes(goal.id)
    ? {
        ...nextGuide,
        postponed: without(guide.postponed, goal.id),
        run: { ...guide.run, goals: [goal, ...guide.run.goals] },
      }
    : nextGuide;
};

export const apply = (guide: Guide, edit: Edit): Guide =>
  Edit.$match(edit, {
    Adapt: (change) => adapt(guide, change),
    SetGoal: (change) => setGoal(guide, change),
    SetPiece: ({ isHeld, itemId }) => ({
      ...guide,
      held: setPresence(guide.held, { id: itemId, isPresent: isHeld }),
    }),
  });

const heldAmong = (guide: Guide, piecesOfKind: readonly Planner.Piece[]) =>
  Array.filter(
    Array.map(piecesOfKind, ({ id }) => id),
    (id) => guide.held.includes(id)
  );

export const toInProgress = (
  guide: Guide,
  { minute, impossibleId }: { minute: number; impossibleId: string }
): Planner.InProgress => ({
  achieved: guide.achieved,
  arcanas: heldAmong(guide, guide.run.arcanas),
  character: guide.run.character,
  impossible: Array.dedupe([...guide.impossible, impossibleId]),
  minute,
  modes: guide.run.modes,
  passives: heldAmong(guide, guide.run.passives),
  planned: goalIds(guide),
  stage: guide.run.stage,
  weapons: heldAmong(guide, guide.run.weapons),
});

/** Goals already done stay listed even though the planner no longer schedules them. */
export const adapt = (
  guide: Guide,
  { impossibleId, plan }: { impossibleId: string; plan: Planner.Plan }
): Guide => {
  const replacement = plan.run ?? { ...guide.run, goals: [] };
  const doneGoals = Array.filter(guide.run.goals, ({ id }) =>
    guide.achieved.includes(id)
  );
  const pendingGoals = Array.filter(
    replacement.goals,
    ({ id }) => !guide.achieved.includes(id)
  );

  const goals = [...doneGoals, ...pendingGoals];

  return {
    ...guide,
    impossible: Array.dedupe([...guide.impossible, impossibleId]),
    // One that was left for another run may fit again in what is left of this.
    postponed: Array.filter(
      Array.dedupe([...guide.postponed, ...plan.postponed]),
      (postponed) => !Array.some(goals, ({ id }) => id === postponed)
    ),
    run: {
      ...replacement,
      character: guide.run.character,
      goals,
      modes: guide.run.modes,
      stage: guide.run.stage,
    },
  };
};
