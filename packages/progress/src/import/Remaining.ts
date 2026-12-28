import { Array, Number, Option, Record } from "effect";

import type { Catalog } from "#catalog";

import type * as Progress from "../Progress.ts";

type Counts = NonNullable<Catalog.Binding["counts"]>;

/** Ids the save does not have add nothing, so the total is never too high. */
const totalOf = ({ ids, list }: Counts, counters: Progress.Counters) => {
  const totals =
    list === "KillCount" ? (counters.defeatedBy ?? {}) : counters.found;
  const known = Array.filter(ids, (id) => Record.has(totals, id));

  return Array.isReadonlyArrayNonEmpty(known)
    ? Number.sumAll(Array.map(known, (id) => totals[id] ?? 0))
    : undefined;
};

/** Fields that say how or where to play, not what the game counts. */
const guidance = new Set(["cumulative", "minMinute"]);
const guidanceWithCounts = new Set([...guidance, "stages"]);

const onlyCounts = (run: Catalog.RunSpec, counts: Counts | undefined) => {
  const allowed = counts ? guidanceWithCounts : guidance;

  return Array.every(Object.keys(run), (field) => allowed.has(field));
};

/**
 * What is left of each cumulative goal, for `PlanRequest.remaining`. Runs
 * played after the save was written are not in it, so it can only be too high.
 */
export const remainingOf = (
  counters: Progress.Counters | undefined,
  catalog: Pick<Catalog.Catalog, "bindings" | "entities" | "objectives">
): Readonly<Record<string, number>> => {
  if (counters === undefined) {
    return {};
  }

  const gameIds = new Map(
    Array.map(catalog.entities, ({ gameId, id }) => [id, gameId] as const)
  );
  const countsById = new Map(
    Array.flatMap(catalog.bindings, ({ counts, entryId }) =>
      counts ? [[entryId, counts] as const] : []
    )
  );

  /** Undefined = it cannot be told. */
  const countedFor = (
    { metric, subject }: Catalog.Cumulative,
    counts: Counts | undefined
  ) => {
    if (counts) {
      return totalOf(counts, counters);
    }

    if (metric === "defeat" && subject === undefined) {
      return counters.defeated;
    }

    const gameId =
      metric === "find" && subject !== undefined
        ? gameIds.get(subject)
        : undefined;

    return gameId === undefined ? undefined : counters.found[gameId];
  };

  const entries = Array.map(catalog.objectives, ({ id, run }) => {
    const counts = countsById.get(id);

    // "With this character" is not what the game's overall totals count.
    if (run?.cumulative === undefined || !onlyCounts(run, counts)) {
      return Option.none();
    }

    const counted = countedFor(run.cumulative, counts);

    return counted === undefined
      ? Option.none()
      : Option.some([
          id,
          Math.max(0, run.cumulative.target - counted),
        ] as const);
  });

  return Record.fromEntries(Array.getSomes(entries));
};
