import { Array, Match, Record, Struct } from "effect";

import type { Catalog } from "#catalog";

import type * as Progress from "../Progress.ts";
import type { SaveLists } from "./SaveFile.ts";

export type RawImport =
  | {
      readonly achievements: Progress.SteamAchievementList;
      readonly source: "steam";
    }
  | {
      readonly counters?: Progress.Counters;
      readonly lists: SaveLists;
      readonly source: "save";
    };

interface Facts {
  readonly covers: (binding: Catalog.Binding) => boolean;
  readonly has: (binding: Catalog.Binding) => boolean;
  readonly unmapped: (bindings: readonly Catalog.Binding[]) => string[];
}

const steamFacts = (achievements: Progress.SteamAchievementList): Facts => {
  const achieved = new Set(achievements.achieved);
  const tracked = new Set(achievements.tracked);

  return {
    covers: ({ steam }) => steam !== undefined && tracked.has(steam),
    has: ({ steam }) => steam !== undefined && achieved.has(steam),
    unmapped: (bindings) => {
      const known = new Set(Array.map(bindings, ({ steam }) => steam));

      return Array.filter(achievements.achieved, (name) => !known.has(name));
    },
  };
};

const saveKey = (list: string, id: number | string) => `${list}:${id}`;

const saveFacts = (lists: SaveLists): Facts => {
  const names = Array.flatMap(Object.entries(lists), ([list, ids]) =>
    Array.map(ids, (id) => saveKey(list, id))
  );
  const saved = new Set(names);

  return {
    covers: ({ save }) => save !== undefined && lists[save.list] !== undefined,
    has: ({ save }) =>
      save !== undefined && saved.has(saveKey(save.list, save.id)),
    unmapped: (bindings) => {
      const known = new Set(
        Array.map(bindings, ({ save }) => save && saveKey(save.list, save.id))
      );

      return Array.filter([...saved], (name) => !known.has(name));
    },
  };
};

const factsOf = Match.type<RawImport>().pipe(
  Match.discriminatorsExhaustive("source")({
    save: ({ lists }) => saveFacts(lists),
    steam: ({ achievements }) => steamFacts(achievements),
  })
);

/** A save counts hundreds of enemies: only the ones some goal asks for stay. */
const relevantCounters = (
  counters: Progress.Counters,
  bindings: readonly Catalog.Binding[]
): Progress.Counters => {
  const wanted = new Set(
    Array.flatMap(bindings, ({ counts }) =>
      counts?.list === "KillCount" ? counts.ids : []
    )
  );
  const defeatedBy = Record.filter(counters.defeatedBy ?? {}, (_, id) =>
    wanted.has(id)
  );

  return {
    ...Struct.omit(counters, ["defeatedBy"]),
    ...(!Record.isEmptyRecord(defeatedBy) && { defeatedBy }),
  };
};

/** Says in catalog entries what an import says in the game's own names. */
export const observe = (
  raw: RawImport,
  bindings: readonly Catalog.Binding[]
): Progress.Observation => {
  const facts = factsOf(raw);
  const entriesWhere = (test: (binding: Catalog.Binding) => boolean) =>
    Array.dedupe(
      Array.map(Array.filter(bindings, test), ({ entryId }) => entryId)
    );

  return {
    ...(raw.source === "save" &&
      raw.counters && {
        counters: relevantCounters(raw.counters, bindings),
      }),
    covered: entriesWhere(facts.covers),
    present: entriesWhere(facts.has),
    source: raw.source,
    unmapped: facts.unmapped(bindings),
  };
};

/**
 * The same import without what the profile already has from that source. The
 * profile would drop those entries anyway, as long as its revision is still the
 * one of `progress`: `expectedRevision` makes sure of it.
 */
export const pendingImport = (
  progress: Pick<Progress.Progress, "marks">,
  observation: Progress.Observation
): Progress.Observation => ({
  ...observation,
  present: Array.filter(observation.present, (entryId) => {
    const mark = progress.marks[entryId];

    return (
      mark?.status !== "confirmed" || !mark.sources.includes(observation.source)
    );
  }),
});

/** What to show the player before anything is saved. */
export const diffImport = (
  progress: Pick<Progress.Progress, "marks">,
  observation: Progress.Observation
): Progress.ImportPreview => {
  const present = new Set(observation.present);
  const statusOf = (entryId: Catalog.EntryId) =>
    progress.marks[entryId]?.status;
  const missing = Array.filter(
    observation.covered,
    (entryId) => !present.has(entryId) && statusOf(entryId) === "confirmed"
  );
  const denied = Array.filter(
    observation.present,
    (entryId) => statusOf(entryId) === "denied"
  );

  return {
    additions: Array.filter(
      observation.present,
      (entryId) => statusOf(entryId) === undefined
    ),
    discrepancies: [
      ...Array.map(missing, (entryId) => ({
        entryId,
        reason: "missing" as const,
      })),
      ...Array.map(denied, (entryId) => ({
        entryId,
        reason: "denied" as const,
      })),
    ],
    unmapped: observation.unmapped,
  };
};
