import { Array, Data, Effect, Schema } from "effect";

import type { Catalog } from "#contracts";

export type SaveListName = NonNullable<Catalog.Binding["save"]>["list"];

const List = Schema.optionalKey(Schema.Array(Schema.String));

/** Only the lists the catalog can recognise. Everything else is ignored. */
const SaveLists = Schema.Struct({
  BoughtCharacters: List,
  CollectedItems: List,
  CollectedWeapons: List,
  Secrets: List,
  UnlockedCharacters: List,
  UnlockedHypers: List,
  UnlockedStages: List,
  UnlockedWeapons: List,
} satisfies Record<SaveListName, typeof List>);
export type SaveLists = typeof SaveLists.Type;

/** The file is not JSON, or its lists do not look like the game's. */
export class SaveUnreadable extends Data.TaggedError("SaveUnreadable")<{
  readonly cause: Schema.SchemaError;
}> {}

/** The file is JSON, but has none of the lists of a save. */
export class NotASave extends Data.TaggedError("NotASave") {}

/** Reads a save in the browser: its text never has to reach the server. */
export const parseSave = Effect.fn("SaveFile.parse")(function* (text: string) {
  const lists = yield* Schema.decodeEffect(Schema.fromJsonString(SaveLists))(
    text
  ).pipe(Effect.mapError((cause) => new SaveUnreadable({ cause })));

  if (Array.isReadonlyArrayEmpty(Object.keys(lists))) {
    return yield* new NotASave();
  }

  return { lists, source: "save" as const };
});
