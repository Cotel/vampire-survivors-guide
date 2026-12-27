import { expect, test } from "@playwright/test";
import { Array, Effect } from "effect";

import { clientOf, newPlayer, signIn } from "./session.ts";

const garlic = "weapon:garlic";
const strong = { consistency: "strong" } as const;

test("la web entrega la app y deja la Api al servidor", async ({ request }) => {
  const page = await request.get("/");
  const session = await request.get("/api/session");
  const steam = await request.get("/api/auth/steam", { maxRedirects: 0 });

  expect(page.headers()["content-type"]).toContain("text/html");
  expect(session.status()).toBe(401);
  expect(steam.status()).toBe(302);
  expect(steam.headers().location).toContain("https://steamcommunity.com/");
});

test("lo que cambia en un dispositivo aparece en el otro y se conserva", async ({
  browser,
  page,
}) => {
  const player = newPlayer();
  const context = await browser.newContext();
  const phone = await context.newPage();
  await signIn(page, player);
  await signIn(phone, player);

  await expect(
    phone.getByRole("button", { name: "I only have the base game" })
  ).toBeVisible();

  await page.getByRole("button", { name: "I only have the base game" }).click();

  const run = { name: "Next run" };

  // The first set-up leaves the player reviewing what Steam knows.
  await page.getByRole("link", { exact: true, name: "Run" }).click();

  await expect(page.getByRole("region", run)).toBeVisible();
  await expect(phone.getByRole("region", run)).toBeVisible();

  await page.reload();

  await expect(page.getByRole("region", run)).toBeVisible();

  await context.close();
});

test("un reintento se aplica una vez y se puede deshacer", async () => {
  const player = newPlayer();
  const marking = {
    marks: [{ entryId: garlic, status: "confirmed" }],
    profileId: player,
  } as const;

  await Effect.gen(function* () {
    const client = yield* clientOf(player);
    const first = yield* client.MarkEntries(marking, { commandId: "c-1" });
    const second = yield* client.MarkEntries(marking, {
      ...strong,
      commandId: "c-1",
    });
    const marked = yield* client.Progress.get(player);

    expect(second.version).toBe(first.version);
    expect(marked?.revision).toBe(1);
    expect(marked?.marks[garlic]?.status).toBe("confirmed");

    yield* client.UndoOperation(
      { operationId: "operation-1", profileId: player },
      strong
    );
    const undone = yield* client.Progress.get(player);

    expect(undone?.marks).toStrictEqual({});
    expect(undone?.operations[0]?.undone).toBeTruthy();
  }).pipe(Effect.scoped, Effect.runPromise);
});

test("nadie lee ni cambia el progreso de otra cuenta", async () => {
  const player = newPlayer();
  const marking = {
    marks: [{ entryId: garlic, status: "confirmed" }],
    profileId: player,
  } as const;

  await Effect.gen(function* () {
    const owner = yield* clientOf(player);
    const other = yield* clientOf(newPlayer());
    yield* owner.MarkEntries(marking, strong);
    const failures = yield* Effect.all([
      Effect.flip(other.Progress.get(player)),
      Effect.flip(other.MarkEntries(marking)),
      Effect.flip(
        other.UndoOperation({ operationId: "operation-1", profileId: player })
      ),
    ]);
    const progress = yield* owner.Progress.get(player);

    expect(Array.map(failures, ({ _tag }) => _tag)).toStrictEqual([
      "NotOwner",
      "NotOwner",
      "NotOwner",
    ]);
    expect(progress?.revision).toBe(1);
  }).pipe(Effect.scoped, Effect.runPromise);
});
