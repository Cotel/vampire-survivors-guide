import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { Array, Effect } from "effect";

import { chooseBaseGame, deviceOf, profileFor, signIn } from "./profile.ts";

const strong = { consistency: "strong" } as const;
const albus = "purchase:albus";
const arca = "purchase:arca-ladonna";
const ariana = "purchase:ariana";

const chooseSave = async (page: Page, bought: readonly string[]) => {
  await page.getByLabel("Save file").setInputFiles({
    buffer: Buffer.from(JSON.stringify({ BoughtCharacters: bought })),
    mimeType: "application/json",
    name: "SaveData",
  });
};

test("importar otra vez con una copia antigua no pierde lo que cambió en otro dispositivo", async ({
  page,
}, { project }) => {
  let isFrozen = false;
  const sent: string[] = [];
  // Only the live progress goes through here: the page keeps an old copy.
  await page.routeWebSocket(/\/api\/rpc/u, (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => {
      if (!isFrozen) {
        socket.send(message);
      }
    });
  });
  page.on("request", (request) => {
    sent.push(request.postData() ?? "");
  });
  const timesSent = (name: string) =>
    Array.filter(sent, (body) => body.includes(name)).length;

  const suffix = project.name === "móvil" ? "910" : "920";
  await page.goto(
    `/api/test-session?profileId=7656119${String(Date.now()).slice(-7)}${suffix}`
  );
  const save = page.getByRole("button", { name: "Save changes" });
  const done = page.getByText("Progress imported.");
  await chooseBaseGame(page);
  await chooseSave(page, ["CIRO"]);
  await save.click();

  await expect(done).toBeVisible();

  const { client, profileId } = await deviceOf(page);
  const readMarks = async () => {
    const progress = await Effect.flatMap(client, (api) =>
      api.Progress.get(profileId)
    ).pipe(Effect.scoped, Effect.runPromise);

    return progress?.marks;
  };

  isFrozen = true;
  // The page still believes Arca is confirmed by the save, and Ariana unknown.
  await Effect.gen(function* () {
    const api = yield* client;
    const progress = yield* api.Progress.get(profileId);
    yield* api.UndoOperation({
      operationId: progress?.operations.at(-1)?.operationId ?? "",
      profileId,
    });
    yield* api.MarkEntries(
      {
        marks: [
          { entryId: albus, status: "confirmed" },
          { entryId: ariana, status: "denied" },
        ],
        profileId,
      },
      strong
    );
  }).pipe(Effect.scoped, Effect.runPromise);
  const changedElsewhere = await readMarks();

  expect(changedElsewhere).toStrictEqual({
    [albus]: { sources: ["manual"], status: "confirmed" },
    [ariana]: { sources: ["manual"], status: "denied" },
  });

  await chooseSave(page, ["CIRO", "FB_ARIANA"]);
  await save.click();

  // Refused: the player reviews the fresh differences before anything is saved.
  await expect(save).toBeEnabled();
  await expect(done).toBeHidden();
  expect(timesSent("ApplyImport")).toBe(2);
  await expect(readMarks()).resolves.toStrictEqual(changedElsewhere);

  await save.click();

  await expect(done).toBeVisible();
  expect(timesSent("ApplyImport")).toBe(3);
  await expect(readMarks()).resolves.toStrictEqual({
    ...changedElsewhere,
    [arca]: { sources: ["save"], status: "confirmed" },
  });
});

test("el recuento que llega tarde no se come el toque en Save changes", async ({
  page,
}, { project }) => {
  const held = Promise.withResolvers<null>();
  await page.route(/\/worker[^/]*\.js/u, async (route) => {
    await held.promise;
    await route.continue();
  });
  await signIn(page, profileFor(28, project.name));
  await chooseBaseGame(page);
  await chooseSave(page, ["CIRO"]);
  const count = page.getByRole("banner").getByText(/^\d+\/\d+$/u);
  const save = page.getByRole("button", { name: "Save changes" });
  await save.scrollIntoViewIfNeeded();

  await expect(save).toBeEnabled();
  await expect(count).toBeHidden();

  // The finger is down when the count arrives, and lifts afterwards.
  await save.hover();
  await page.mouse.down();
  held.resolve(null);

  await expect(count).toBeVisible();

  await page.mouse.up();

  await expect(page.getByText("Progress imported.")).toBeVisible();

  const { client, profileId } = await deviceOf(page);
  const progress = await Effect.flatMap(client, (api) =>
    api.Progress.get(profileId)
  ).pipe(Effect.scoped, Effect.runPromise);

  expect(progress?.marks[arca]).toStrictEqual({
    sources: ["save"],
    status: "confirmed",
  });
});

// The local server plays Steam: it answers by the last digit of the profile.
const steamFailures = [
  {
    lastDigit: 8,
    text: "Your Steam profile hides your achievements. In Steam's privacy settings, set “My profile” and “Game details” to public and try again.",
    title: "un perfil de Steam privado explica qué hacer público",
  },
  {
    lastDigit: 9,
    text: "Steam isn't responding right now. Your saved progress hasn't changed.",
    title: "si Steam no responde, dice que el progreso sigue igual",
  },
];

for (const { lastDigit, text, title } of steamFailures) {
  test(title, async ({ page }, { project }) => {
    await signIn(
      page,
      `${profileFor(29, project.name).slice(0, -2)}${project.name === "móvil" ? 1 : 2}${lastDigit}`
    );
    await page
      .getByRole("button", { name: "I only have the base game" })
      .click();

    await expect(page.getByRole("alert")).toHaveText(text);
    await expect(
      page.getByRole("button", { name: "Update from Steam" })
    ).toBeEnabled();
    await expect(
      page.getByRole("button", { name: "Save changes" })
    ).toBeHidden();
  });
}
