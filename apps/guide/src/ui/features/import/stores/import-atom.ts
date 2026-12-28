import { Effect, Option } from "effect";
import { Atom } from "effect/reactivity";

import { diffImport, GuideApi, observe, pendingImport } from "#api";
import type { Progress } from "#contracts";
import { freshId, resend, runtime } from "#ui/lib/client.ts";
import * as Failure from "#ui/lib/failure.ts";
import { makeProgram } from "#ui/lib/program.ts";
import { accountAtom, startOverWhenSignedOut } from "#ui/stores/account.ts";
import { catalogAtom } from "#ui/stores/catalog.ts";

import { currentProgress, readSave, readSteam } from "../api/read.ts";
import * as Import from "./import.ts";

/** The save the player chose. It never leaves the browser. */
export const saveFileAtom = Atom.keepAlive(
  Atom.make<Option.Option<File>>(Option.none())
);

export const importAtom = makeProgram({
  initial: Import.Import.Idle(),
  run: () => importCommandAtom,
  update: Import.update,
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
