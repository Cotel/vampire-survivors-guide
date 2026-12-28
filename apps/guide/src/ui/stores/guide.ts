import { Array, Schema } from "effect";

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

const toggle = (ids: readonly string[], id: string): readonly string[] =>
  ids.includes(id)
    ? Array.filter(ids, (current) => current !== id)
    : [...ids, id];

export const toggleAchieved = (guide: Guide, goalId: string): Guide => ({
  ...guide,
  achieved: toggle(guide.achieved, goalId),
});

export const toggleHeld = (guide: Guide, itemId: string): Guide => ({
  ...guide,
  held: toggle(guide.held, itemId),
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

  return {
    ...guide,
    impossible: Array.dedupe([...guide.impossible, impossibleId]),
    postponed: Array.dedupe([...guide.postponed, ...plan.postponed]),
    run: {
      ...replacement,
      character: guide.run.character,
      goals: [...doneGoals, ...pendingGoals],
      modes: guide.run.modes,
      stage: guide.run.stage,
    },
  };
};
