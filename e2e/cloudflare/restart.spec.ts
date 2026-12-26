import { expect, test } from "@playwright/test";
import { Effect } from "effect";

import type { Ids } from "#contracts";

import { makePlace, removePlace, startServer, statusOf } from "./server.ts";
import type { Place, Server } from "./server.ts";
import { clientOf, newPlayer } from "./session.ts";

const garlic = "weapon:garlic";
const whip = "weapon:whip";
const strong = { consistency: "strong" } as const;

const marking = (player: Ids.ProfileId, entryId: string) =>
  ({
    marks: [{ entryId, status: "confirmed" }],
    profileId: player,
  }) as const;

const progressOf = async (player: Ids.ProfileId, { origin }: Server) =>
  await clientOf(player, origin).pipe(
    Effect.flatMap((client) => client.Progress.get(player)),
    Effect.scoped,
    Effect.runPromise
  );

let place: Place;
let server: Server | undefined;

test.beforeEach(async () => {
  place = await makePlace();
});

test.afterEach(async () => {
  await server?.stop("SIGKILL");
  await removePlace(place);
});

const restart = async (running: Server, signal: "SIGINT" | "SIGKILL") => {
  await running.stop(signal);

  expect(await statusOf(running.origin)).toBeNull();

  server = await startServer(place);

  return server;
};

test("el progreso y deshacer sobreviven a reiniciar el servidor", async () => {
  const player = newPlayer();
  const first = await startServer(place);
  server = first;

  await Effect.gen(function* () {
    const client = yield* clientOf(player, first.origin);
    yield* client.MarkEntries(marking(player, garlic), {
      ...strong,
      commandId: "garlic",
    });
    yield* client.MarkEntries(marking(player, whip), strong);
    yield* client.UndoOperation(
      { operationId: "operation-2", profileId: player },
      strong
    );
  }).pipe(Effect.scoped, Effect.runPromise);
  const before = await progressOf(player, first);

  expect(Object.keys(before?.marks ?? {})).toStrictEqual([garlic]);
  expect(before?.operations).toHaveLength(2);

  const second = await restart(first, "SIGINT");

  expect(await progressOf(player, second)).toStrictEqual(before);

  await Effect.gen(function* () {
    const client = yield* clientOf(player, second.origin);
    // The answer was lost in the restart, so the device sends it again.
    yield* client.MarkEntries(marking(player, garlic), {
      ...strong,
      commandId: "garlic",
    });
    const retried = yield* client.Progress.get(player);

    expect(retried).toStrictEqual(before);

    yield* client.UndoOperation(
      { operationId: "operation-1", profileId: player },
      strong
    );
  }).pipe(Effect.scoped, Effect.runPromise);
  const undone = await progressOf(player, second);

  expect(undone?.marks).toStrictEqual({});

  const third = await restart(second, "SIGKILL");

  expect(await progressOf(player, third)).toStrictEqual(undone);
});
