import { Data, Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import type { Ids, Progress } from "#contracts";
import { diffImport, GuideApi, observe, parseSave } from "#domain";

import { Import } from "../state/index.ts";
import { accountAtom, startOverWhenSignedOut } from "./account.ts";
import { catalogAtom } from "./catalog.ts";
import { freshId, resend, runtime } from "./client.ts";
import * as Failure from "./Failure.ts";
import { makeProgram } from "./program.ts";
import { emptyProgress } from "./session.ts";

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

const importCommandAtom: Atom.Writable<unknown, Import.Command> =
  Atom.keepAlive(
    runtime.fn<Import.Command>()(
      Effect.fnUntraced(function* (command, get) {
        const client = yield* GuideApi.Client;
        const maybeProfileId = yield* get.result(accountAtom);
        const profileId = yield* Effect.fromOption(maybeProfileId);
        const dispatch = (message: Import.Message) =>
          Effect.sync(() => {
            get.set(importAtom, message);
          });
        const read = Effect.fnUntraced(function* (
          source: Progress.ImportSource
        ) {
          const catalog = yield* get.result(catalogAtom);
          const raw = yield* source === "steam"
            ? readSteam(profileId)
            : readSave(get(saveFileAtom));
          // Not the copy on screen: after a stale revision it may still be old.
          const saved = yield* client.Progress.get(profileId).pipe(resend);
          const progress = saved ?? emptyProgress;
          const observation = observe(raw, catalog.bindings);

          return Import.Message.ReceivedPreview({
            expectedRevision: progress.revision,
            observation,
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
              Effect.catchTag("StalePreview", () =>
                Effect.succeed(Import.Message.FoundStaleRevision())
              ),
              Effect.catch((error) =>
                Effect.succeed(
                  Import.Message.FailedImport({ reason: Failure.textOf(error) })
                )
              ),
              Effect.flatMap(dispatch)
            ),
          Read: ({ source }) =>
            read(source).pipe(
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
