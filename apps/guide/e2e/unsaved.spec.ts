import { expect, test } from "@playwright/test";
import type { Page, WebSocketRoute } from "@playwright/test";
import { Array, Effect } from "effect";

import {
  goalsOf,
  isSave,
  loseSaves,
  outlastRetries,
  play,
  readRun,
  tickTwo,
  unsaved,
} from "./outage.ts";
import {
  chooseBaseGame,
  deviceOf,
  openSection,
  profileFor,
  readProgress,
  settled,
  signIn,
  startRun,
} from "./profile.ts";

const expectBothSaved = async (page: Page) => {
  await settled(page);
  const run = await readRun(page);

  expect(run?.guide.achieved).toHaveLength(2);

  await page.reload();
  await settled(page);

  await expect(
    goalsOf(page).getByRole("checkbox", { checked: true })
  ).toHaveCount(2);
};

test("lo marcado sin conexión se ve pendiente y se guarda solo al volver", async ({
  context,
  page,
}, { project }) => {
  await play(page, profileFor(60, project.name));
  await context.setOffline(true);
  await outlastRetries(page, async () => {
    await tickTwo(page);
  });

  await expect(page.getByText(unsaved)).toBeInViewport();
  await expect(page.getByText("Saving…")).toBeHidden();

  await context.setOffline(false);
  await expectBothSaved(page);
});

test("un guardado que se pierde se reenvía hasta que el servidor contesta", async ({
  page,
}, { project }) => {
  await play(page, profileFor(61, project.name));
  const server = await loseSaves(page);
  await outlastRetries(page, async () => {
    await tickTwo(page);
  });

  await expect(page.getByText(unsaved)).toBeInViewport();
  await expect(page.getByRole("alert")).toBeHidden();
  // The second one waits for its turn, and a resend is always the same command.
  expect(Array.dedupe(server.sent)).toHaveLength(1);

  server.isDown = false;
  await expectBothSaved(page);
});

test("ConsistencyTimeout es un guardado, no un fallo", async ({ page }, {
  project,
}) => {
  await play(page, profileFor(62, project.name));
  await page.route("**/api/rpc/", async (route) => {
    const response = await route.fetch();
    const text = await response.text();
    await route.fulfill({
      body: isSave(route)
        ? text.replace(
            /"exit":\{"_tag":"Success","value":\{.*?"version":(?<version>\d+).*\}\}(?=\}\n)/u,
            '"exit":{"_tag":"Failure","cause":[{"_tag":"Fail","error":{"_tag":"ConsistencyTimeout","key":"k","stream":"s","version":$<version>,"view":"Progress"}}]}'
          )
        : text,
      response,
    });
  });
  await tickTwo(page);
  await expectBothSaved(page);
});

test("el navegador pregunta antes de recargar con algo sin guardar", async ({
  page,
}, { project }) => {
  await play(page, profileFor(63, project.name));
  const server = await loseSaves(page);
  await tickTwo(page);

  await expect(page.getByText(unsaved)).toBeVisible();

  const asked = page.waitForEvent("dialog");
  const reloading = page.evaluate("location.reload()");
  const dialog = await asked;

  expect(dialog.type()).toBe("beforeunload");

  await dialog.dismiss();
  await reloading;
  server.isDown = false;

  await expect(page.getByText(unsaved)).toBeHidden();

  // Playwright accepts by itself a question nobody expects: this one would hang.
  const questions = Array.empty<string>();
  page.on("dialog", async (question) => {
    questions.push(question.type());
    await question.accept();
  });
  await expectBothSaved(page);

  expect(questions).toStrictEqual([]);
});

test("un reenvío tardío se suma a lo que cambió otro dispositivo", async ({
  page,
}, { project }) => {
  await play(page, profileFor(64, project.name));
  const server = await loseSaves(page);
  await tickTwo(page);

  await expect(page.getByText(unsaved)).toBeVisible();

  const { client, profileId } = await deviceOf(page);
  const run = await readRun(page);

  if (!run) {
    throw new Error("No run in progress");
  }

  const held = [...run.guide.held, "passive:from-the-phone"];
  await Effect.flatMap(client, (api) =>
    api.AdaptRun({
      guide: { ...run.guide, held },
      objectives: run.objectives,
      profileId,
      replaces: run.guide,
      runId: run.runId,
    })
  ).pipe(Effect.scoped, Effect.runPromise);
  server.isDown = false;
  await expectBothSaved(page);
  const saved = await readRun(page);

  expect(saved?.guide.held).toStrictEqual(held);
});

test("un reenvío tardío no revive una run cerrada en otro dispositivo, y lo dice", async ({
  page,
}, { project }) => {
  await play(page, profileFor(65, project.name));
  const server = await loseSaves(page);
  await tickTwo(page);

  await expect(page.getByText(unsaved)).toBeVisible();

  const { client, profileId } = await deviceOf(page);
  const run = await readRun(page);

  if (!run) {
    throw new Error("No run in progress");
  }

  await Effect.flatMap(client, (api) =>
    api.DiscardRun({ profileId, runId: run.runId })
  ).pipe(Effect.scoped, Effect.runPromise);
  server.isDown = false;

  await expect(page.getByRole("alert")).toContainText(
    "This run is already closed, maybe from another device. Your last changes to it weren't saved."
  );
  await expect(page.getByText(unsaved)).toBeHidden();
  await expect(page.getByRole("region", { name: "Next run" })).toBeVisible();
  await expect(readRun(page)).resolves.toBeNull();
});

test("empezar, marcar y terminar sin servidor llega entero y en orden", async ({
  page,
}, { project }) => {
  await signIn(page, profileFor(66, project.name));
  await chooseBaseGame(page);
  let isDown = true;
  await page.route("**/api/rpc/", async (route) => {
    await (isDown ? route.abort() : route.continue());
  });
  await outlastRetries(page, async () => {
    await startRun(page);
    await tickTwo(page);
    await page.getByRole("button", { name: "Finish run" }).click();
    await page.getByRole("button", { name: "I got them all" }).click();
    await page.getByRole("button", { name: "Save result" }).click();
  });

  await expect(page.getByText(unsaved)).toBeInViewport();

  isDown = false;
  await settled(page);

  await expect(page.getByRole("region", { name: "Next run" })).toBeVisible();

  const progress = await readProgress(page);

  expect(progress?.activeRun).toBeNull();
  expect(progress?.operations).toMatchObject([{ kind: "run" }]);
});

const signInLink = (page: Page) =>
  page.getByRole("link", { name: "Sign in with Steam" });

const expectSignInSaysSo = async (page: Page) => {
  await expect(signInLink(page)).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText(
    "Your session ended, and your last changes may not have been saved. Please sign in again."
  );
  await expect(page).toHaveURL("/");
};

/** Every question of the browser: nobody should have to answer one here. */
const recordQuestions = (page: Page) => {
  const questions = Array.empty<string>();
  page.on("dialog", async (question) => {
    questions.push(question.type());
    await question.accept();
  });

  return questions;
};

test("si la sesión caducó, el guardado pendiente no se pierde en silencio", async ({
  page,
}, { project }) => {
  await play(page, profileFor(67, project.name));
  const questions = recordQuestions(page);
  const server = await loseSaves(page);
  await tickTwo(page);

  await expect(page.getByText(unsaved)).toBeVisible();

  await page.context().clearCookies();
  server.isDown = false;
  await expectSignInSaysSo(page);

  expect(questions).toStrictEqual([]);
});

for (const { hasPending, id, name } of [
  { hasPending: true, id: 68, name: "lo dice si queda algo pendiente" },
  { hasPending: false, id: 69, name: "no avisa si estaba todo guardado" },
]) {
  test(`si la vista en vivo descubre que la sesión caducó, ${name}`, async ({
    page,
  }, { project }) => {
    const live = Array.empty<WebSocketRoute>();
    await page.routeWebSocket(/\/api\/rpc/u, (socket) => {
      live.push(socket);
      socket.connectToServer();
    });
    await play(page, profileFor(id, project.name));
    const questions = recordQuestions(page);
    await loseSaves(page);

    if (hasPending) {
      await tickTwo(page);

      await expect(page.getByText(unsaved)).toBeVisible();
    }

    await page.context().clearCookies();
    await live.at(-1)?.close({ code: 1012 });

    await (hasPending
      ? expectSignInSaysSo(page)
      : expect(signInLink(page)).toBeVisible());

    await expect(page.getByRole("alert")).toHaveCount(hasPending ? 1 : 0);

    expect(questions).toStrictEqual([]);
  });
}

test("si la sesión caducó, marcar un objetivo tampoco se pierde en silencio", async ({
  page,
}, { project }) => {
  await signIn(page, profileFor(70, project.name));
  await chooseBaseGame(page);
  await openSection(page, "Progress");
  const goals = page.getByRole("region", { name: "All your goals" });
  await goals.getByRole("checkbox").first().check();
  await page.context().clearCookies();
  await goals.getByRole("button", { name: "Save 1 change" }).click();
  await expectSignInSaysSo(page);
});
