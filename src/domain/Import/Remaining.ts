import { Array, Option, Record } from "effect";

import type { Catalog, Progress } from "#contracts";

/** What the game counts for this goal so far. Undefined = it cannot be told. */
const countedFor = (
  { metric, subject }: Catalog.Cumulative,
  counters: Progress.Counters,
  gameIds: ReadonlyMap<string, string | undefined>
) => {
  if (metric === "defeat" && subject === undefined) {
    return counters.defeated;
  }

  const gameId =
    metric === "find" && subject !== undefined
      ? gameIds.get(subject)
      : undefined;

  return gameId === undefined ? undefined : counters.found[gameId];
};

/**
 * What is left of each cumulative goal, for `PlanRequest.remaining`. Runs
 * played after the save was written are not in it, so it can only be too high.
 */
export const remainingOf = (
  counters: Progress.Counters | undefined,
  catalog: Pick<Catalog.Catalog, "entities" | "objectives">
): Readonly<Record<string, number>> => {
  if (counters === undefined) {
    return {};
  }

  const gameIds = new Map(
    Array.map(catalog.entities, ({ gameId, id }) => [id, gameId] as const)
  );
  const entries = Array.map(catalog.objectives, ({ id, run }) => {
    const cumulative = run?.cumulative;

    // "With this character" is not what the game's overall totals count.
    if (cumulative === undefined || Object.keys(run ?? {}).length > 1) {
      return Option.none();
    }

    const counted = countedFor(cumulative, counters, gameIds);

    return counted === undefined
      ? Option.none()
      : Option.some([id, Math.max(0, cumulative.target - counted)] as const);
  });

  return Record.fromEntries(Array.getSomes(entries));
};
