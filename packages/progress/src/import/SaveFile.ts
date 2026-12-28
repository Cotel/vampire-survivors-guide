import { Array, Data, Effect, Number, Record, Schema } from "effect";

import type { Catalog } from "#catalog";

import type * as Progress from "../Progress.ts";

export type SaveListName = NonNullable<Catalog.Binding["save"]>["list"];

const Names = Schema.optionalKey(Schema.Array(Schema.String));
const Numbers = Schema.optionalKey(Schema.Array(Schema.Int));

/** Only the lists the catalog can recognise. Everything else is ignored. */
const SaveLists = Schema.Struct({
  Achievements: Names,
  BoughtCharacters: Names,
  CollectedItems: Names,
  CollectedWeapons: Names,
  OpenedCoffins: Names,
  Secrets: Names,
  UnlockedArcanas: Numbers,
} satisfies Record<SaveListName, typeof Names | typeof Numbers>);
export type SaveLists = typeof SaveLists.Type;

/** Left unchecked: an odd counter must not spoil the rest of the import. */
const SaveFile = Schema.Struct({
  ...SaveLists.fields,
  KillCount: Schema.optionalKey(Schema.Unknown),
  PickupCount: Schema.optionalKey(Schema.Unknown),
});

const isCount = Schema.is(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)));

const isRecord = Schema.is(Schema.Record(Schema.String, Schema.Unknown));

const countsIn = (value: unknown) =>
  isRecord(value) ? Record.filter(value, isCount) : undefined;

const countersIn = (
  save: Pick<typeof SaveFile.Type, "KillCount" | "PickupCount">
): { readonly counters?: Progress.Counters } => {
  const kills = countsIn(save.KillCount);
  const found = countsIn(save.PickupCount);

  if (kills === undefined && found === undefined) {
    return {};
  }

  return {
    counters: {
      ...(kills && {
        defeated: Number.sumAll(Record.values(kills)),
        defeatedBy: kills,
      }),
      found: found ?? {},
    },
  };
};

/** The file is not JSON, or its lists do not look like the game's. */
export class SaveUnreadable extends Data.TaggedError("SaveUnreadable")<{
  readonly cause: Schema.SchemaError;
}> {}

/** The file is JSON, but has none of the lists of a save. */
export class NotASave extends Data.TaggedError("NotASave") {}

/** Reads a save in the browser: its text never has to reach the server. */
export const parseSave = Effect.fn("SaveFile.parse")(function* (text: string) {
  const { KillCount, PickupCount, ...lists } = yield* Schema.decodeEffect(
    Schema.fromJsonString(SaveFile)
  )(text).pipe(Effect.mapError((cause) => new SaveUnreadable({ cause })));

  if (Array.isReadonlyArrayEmpty(Object.keys(lists))) {
    return yield* new NotASave();
  }

  return {
    ...countersIn({ KillCount, PickupCount }),
    lists,
    source: "save" as const,
  };
});
