import { Data, Effect, Option } from "effect";
import type { Atom } from "effect/reactivity";

import { GuideApi, parseSave } from "#api";
import type { Ids } from "#contracts";
import { resend } from "#ui/lib/client.ts";
import { connectionAtom, emptyProgress } from "#ui/stores/live-progress.ts";
import { sessionAtom } from "#ui/stores/session-atom.ts";

class NoFile extends Data.TaggedError("NoFile") {}

class FileUnreadable extends Data.TaggedError("FileUnreadable")<{
  readonly cause: unknown;
}> {}

export const readSave = Effect.fn("Import.readSave")(function* (
  maybeFile: Option.Option<File>
) {
  const file = yield* Effect.fromOption(maybeFile).pipe(
    Effect.mapError(() => new NoFile())
  );
  const text = yield* Effect.tryPromise({
    catch: (cause) => new FileUnreadable({ cause }),
    try: async () => await file.text(),
  });

  return yield* parseSave(text);
});

export const readSteam = Effect.fn("Import.readSteam")(function* (
  profileId: Ids.ProfileId
) {
  const client = yield* GuideApi.Client;
  const achievements = yield* client
    .SteamAchievements({ profileId })
    .pipe(resend);

  return { achievements, source: "steam" as const };
});

/**
 * The live copy costs the server nothing, so the profile is only asked for when
 * that copy is missing, may have stopped, or is older than `minimumRevision`.
 * If it still misses a change, `ApplyImport` answers `StalePreview`.
 */
export const currentProgress = Effect.fnUntraced(function* (
  get: Atom.FnContext,
  profileId: Ids.ProfileId,
  minimumRevision: number
) {
  const live = Option.filter(
    get(sessionAtom).maybeProgress,
    ({ revision }) =>
      get(connectionAtom) === "Live" && revision >= minimumRevision
  );

  if (Option.isSome(live)) {
    return live.value;
  }

  const client = yield* GuideApi.Client;
  const saved = yield* client.Progress.get(profileId).pipe(resend);

  return saved ?? emptyProgress;
});
