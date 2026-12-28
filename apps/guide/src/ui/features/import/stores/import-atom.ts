import { Data, Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { diffImport, GuideApi, observe, parseSave, pendingImport } from "#api";
import type { Ids, Progress } from "#contracts";
import { freshId, resend, runtime } from "#ui/lib/client.ts";
import * as Failure from "#ui/lib/failure.ts";
import { makeProgram } from "#ui/lib/program.ts";
import { accountAtom, startOverWhenSignedOut } from "#ui/stores/account.ts";
import { catalogAtom } from "#ui/stores/catalog.ts";
import {
  connectionAtom,
  emptyProgress,
  sessionAtom,
} from "#ui/stores/session-atom.ts";

import * as Import from "./import.ts";

class NoFile extends Data.TaggedError("NoFile") {}

class FileUnreadable extends Data.TaggedError("FileUnreadable")<{
  readonly cause: unknown;
}> {}

/** The save the player chose. It never leaves the browser. */
export const saveFileAtom = Atom.keepAlive(
  Atom.make<Option.Option<File>>(Option.none())
);

export const importAtom = makeProgram({
  initial: Import.Import.Idle(),
  run: () => importCommandAtom,
  update: Import.update,
});

const readSave = Effect.fn("Import.readSave")(function* (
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

const readSteam = Effect.fn("Import.readSteam")(function* (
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
const currentProgress = Effect.fnUntraced(function* (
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

const importCommandAtom: Atom.Writable<unknown, Import.Command> =
  Atom.keepAlive(
    runtime.fn<Import.Command>()(
      Effect.fnUntraced(function* (command, get) {
        const client = yield* GuideApi.Client;
        const maybeProfileId = yield* get.result(accountAtom);
        const profileId = yield* Effect.fromOption(maybeProfileId);
        // `get.set` does nothing once a newer command starts: its answer would be lost.
        const { registry } = get;
        const dispatch = (message: Import.Message) =>
          Effect.sync(() => {
            registry.set(importAtom, message);
          });
        const read = Effect.fnUntraced(function* (
          source: Progress.ImportSource,
          minimumRevision: number
        ) {
          const catalog = yield* get.result(catalogAtom);
          const raw = yield* source === "steam"
            ? readSteam(profileId)
            : readSave(get(saveFileAtom));
          const progress = yield* currentProgress(
            get,
            profileId,
            minimumRevision
          );
          const observation = observe(raw, catalog.bindings);

          return Import.Message.ReceivedPreview({
            expectedRevision: progress.revision,
            observation: pendingImport(progress, observation),
            preview: diffImport(progress, observation),
          });
        });

        yield* Import.Command.$match(command, {
          Apply: ({ expectedRevision, observation, resolutions }) =>
            Effect.gen(function* () {
              const commandId = yield* freshId;
              yield* client
                .ApplyImport(
                  {
                    ...(observation.counters && {
                      counters: observation.counters,
                    }),
                    expectedRevision,
                    present: observation.present,
                    profileId,
                    resolutions,
                    source: observation.source,
                  },
                  { commandId }
                )
                .pipe(resend);

              return Import.Message.SucceededImport();
            }).pipe(
              startOverWhenSignedOut,
              Effect.catchTag("StalePreview", ({ revision }) =>
                Effect.succeed(Import.Message.FoundStaleRevision({ revision }))
              ),
              Effect.catch((error) =>
                Effect.succeed(
                  Import.Message.FailedImport({ reason: Failure.textOf(error) })
                )
              ),
              Effect.flatMap(dispatch)
            ),
          Read: ({ minimumRevision, source }) =>
            read(source, minimumRevision).pipe(
              startOverWhenSignedOut,
              Effect.catch((error) =>
                Effect.succeed(
                  Import.Message.FailedReading({
                    reason: Failure.textOf(error),
                  })
                )
              ),
              Effect.flatMap(dispatch)
            ),
        });
      }),
      { concurrent: true }
    )
  );
