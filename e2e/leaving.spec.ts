import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { Effect } from "effect";

import {
  chooseBaseGame,
  deviceOf,
  openSection,
  profileFor,
  signIn,
} from "./profile.ts";

/** Keeps what the page sends from reaching the server until released. */
const holdRequests = async (page: Page, url: string, method: string) => {
  const held = Promise.withResolvers<null>();
  await page.route(url, async (route) => {
    if (route.request().method() === method) {
      await held.promise;
    }

    await route.continue();
  });

  return () => {
    held.resolve(null);
  };
};

const readProgress = async (page: Page) => {
  const { client, profileId } = await deviceOf(page);

  return await Effect.flatMap(client, (api) =>
    api.Progress.get(profileId)
  ).pipe(Effect.scoped, Effect.runPromise);
};

const nextRun = { name: "Next run" };
const latestChanges = { name: "Latest changes" };

test("la primera elección de DLC se guarda aunque la pantalla cambie antes", async ({
  page,
}, { project }) => {
  await signIn(page, profileFor(31, project.name));
  const release = await holdRequests(page, "**/api/rpc/", "POST");
  await page.getByLabel("Tides of the Foscari").check();
  await page.getByRole("button", { name: "Save my DLCs" }).click();

  await expect(
    page.getByRole("region", { name: "Import progress" })
  ).toBeVisible();

  release();
  await openSection(page, "Run");

  await expect(page.getByRole("region", nextRun)).toBeVisible();

  const progress = await readProgress(page);

  expect(progress?.setup?.dlcs).toStrictEqual(["foscari"]);
});

test("marcar y deshacer se guardan aunque se cambie de sección antes", async ({
  page,
}, { project }) => {
  await signIn(page, profileFor(32, project.name));
  await chooseBaseGame(page);
  await openSection(page, "Progress");
  const goals = page.getByRole("region", { name: "All your goals" });
  await goals.getByRole("checkbox").first().check();
  const releaseMark = await holdRequests(page, "**/api/rpc/", "POST");
  await goals.getByRole("button", { name: "Save 1 change" }).click();
  await openSection(page, "Run");

  await expect(page.getByRole("region", nextRun)).toBeVisible();

  releaseMark();
  await openSection(page, "Progress");
  const changes = page.getByRole("region", latestChanges);

  await expect(changes.getByRole("listitem")).toHaveCount(1);

  await page.unrouteAll({ behavior: "wait" });
  const releaseUndo = await holdRequests(page, "**/api/rpc/", "POST");
  await changes.getByRole("button", { name: "Undo" }).click();
  await openSection(page, "Run");

  await expect(page.getByRole("region", nextRun)).toBeVisible();

  releaseUndo();
  await openSection(page, "Progress");

  await expect(changes).toContainText("undone");

  const progress = await readProgress(page);

  expect(progress?.marks).toStrictEqual({});
});

test("cerrar sesión se cumple aunque se cambie de sección antes", async ({
  page,
}, { project }) => {
  await signIn(page, profileFor(33, project.name));
  await chooseBaseGame(page);
  await openSection(page, "Profile");
  const release = await holdRequests(page, "**/api/session", "DELETE");
  await page.getByRole("button", { name: "Sign out" }).click();
  await openSection(page, "Run");

  await expect(page.getByRole("region", nextRun)).toBeVisible();

  release();

  await expect(
    page.getByRole("link", { name: "Sign in with Steam" })
  ).toBeVisible();
});

test("el aviso de un deshacer fallido no reaparece al volver", async ({
  page,
}, { project }) => {
  await signIn(page, profileFor(34, project.name));
  await chooseBaseGame(page);
  await openSection(page, "Progress");
  const goals = page.getByRole("region", { name: "All your goals" });
  await goals.getByRole("checkbox").first().check();
  await goals.getByRole("button", { name: "Save 1 change" }).click();
  await page.route("**/api/rpc/", async (route) => {
    const body = route.request().postData() ?? "";
    await route.continue({
      postData: body.replace(
        /"operationId":"[^"]+"/u,
        '"operationId":"dropped"'
      ),
    });
  });
  const changes = page.getByRole("region", latestChanges);
  await changes.getByRole("button", { name: "Undo" }).click();

  await expect(changes.getByRole("alert")).toBeVisible();

  await openSection(page, "Run");

  await expect(page.getByRole("region", nextRun)).toBeVisible();

  await openSection(page, "Progress");

  await expect(changes).toBeVisible();
  await expect(changes.getByRole("alert")).toBeHidden();
});
