import { expect, test } from "@playwright/test";
import type { Page, WebSocketRoute } from "@playwright/test";

import { catalog, confirmAllBut } from "./profile.ts";

/** One profile per test and device: the local server keeps them all in memory. */
const signIn = async (page: Page, profile: string) => {
  await page.goto(`/api/test-session?profileId=${profile}`);

  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
};

const profileFor = (id: number, project: string) =>
  `7656119${String(Date.now()).slice(-7)}${id}${project === "móvil" ? 1 : 2}0`;

test("un perfil nuevo recibe su próxima run", async ({ page }, { project }) => {
  await signIn(page, profileFor(1, project.name));
  await page.getByRole("button", { name: "I only have the base game" }).click();

  const run = page.getByRole("region", { name: "Next run" });

  await expect(run.getByRole("heading", { level: 2 })).toBeVisible();

  await expect(run.getByRole("listitem").first()).toBeVisible();
});

test("al cambiar de cuenta no queda nada de la anterior", async ({ page }, {
  project,
}) => {
  await signIn(page, profileFor(2, project.name));
  await page.getByRole("button", { name: "I only have the base game" }).click();

  await expect(page.getByRole("region", { name: "Next run" })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();

  await expect(
    page.getByRole("link", { name: "Sign in with Steam" })
  ).toBeVisible();

  await signIn(page, profileFor(3, project.name));

  await expect(
    page.getByRole("button", { name: "I only have the base game" })
  ).toBeVisible();
});

test("recupera por una sola conexión lo que cambió mientras estaba cortada", async ({
  context,
  page,
}, { project }) => {
  const live: WebSocketRoute[] = [];
  await page.routeWebSocket(/\/api\/rpc/u, (socket) => {
    live.push(socket);
    socket.connectToServer();
  });
  await signIn(page, profileFor(4, project.name));

  await expect(
    page.getByRole("button", { name: "I only have the base game" })
  ).toBeVisible();
  expect(live).toHaveLength(1);

  await live[0]?.close({ code: 1012 });
  const phone = await context.newPage();
  await phone.goto("/");
  await phone
    .getByRole("button", { name: "I only have the base game" })
    .click();

  await expect(page.getByRole("region", { name: "Next run" })).toBeVisible();
  expect(live).toHaveLength(2);
});

/** Keeps in `requests` everything the page asks the planner. */
const recordWorkerMessages = `
  globalThis.requests = [];
  globalThis.Worker = class extends Worker {
    postMessage(message, options) {
      requests.push(message);
      super.postMessage(message, options);
    }
  };
`;

test("lo que falta según el guardado llega al motor", async ({ page }, {
  project,
}) => {
  await page.addInitScript({ content: recordWorkerMessages });
  await signIn(page, profileFor(5, project.name));
  await page.getByRole("button", { name: "I only have the base game" }).click();
  await page.getByLabel("Save file").setInputFiles({
    buffer: Buffer.from(
      JSON.stringify({ KillCount: { BAT1: 40_000 }, UnlockedWeapons: [] })
    ),
    mimeType: "application/json",
    name: "SaveData",
  });
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByText("Progress imported.")).toBeVisible();
  await expect
    // Only the last one: an earlier message carries the whole catalog.
    .poll(async () => await page.evaluate<unknown>("requests.at(-1)"))
    .toMatchObject({
      request: {
        remaining: { "achievement:Defeat100KEnemies": 60_000 },
      },
      type: "plan",
    });
});

test("avisa de lo que no está confirmado y dice qué falta por saber", async ({
  page,
}, { project }) => {
  const goal = "achievement:Defeat5000Enemies";
  const gap = catalog.objectives.find(({ id }) => id === goal)?.verification
    .gaps[0];
  await signIn(page, profileFor(6, project.name));
  await confirmAllBut(page, goal);

  const run = page.getByRole("region", { name: "Next run" });

  await expect(run.getByRole("note")).toContainText("something unconfirmed");
  await expect(run.getByText(`Not confirmed: ${gap}`)).toBeVisible();
  await expect(
    page
      .getByRole("region", {
        name: "Pending goals with something unconfirmed (1)",
      })
      .getByRole("listitem")
  ).toHaveCount(1);
});

test("pregunta por el paso hecho y propone el que falta", async ({ page }, {
  project,
}) => {
  await signIn(page, profileFor(7, project.name));
  await confirmAllBut(page, "achievement:TP_Maria_unlock", [
    "base",
    "castlevania",
    "moonspell",
  ]);

  const question = page.getByRole("region", { name: "Question" });
  const goals = page
    .getByRole("region", { name: "Next run" })
    .getByRole("region", { name: "Goals" });

  await expect(question).toContainText("Have you completed any stage with");
  await expect(goals).toContainText("(step towards “Maria Renard”)");
  await expect(
    page.getByRole("region", { name: "Outside your total" })
  ).toContainText("Legacy of the Bloodmoon");

  await question.getByRole("button", { exact: true, name: "Yes" }).click();

  await expect(question).toBeHidden();
  await expect(goals.getByRole("listitem")).toHaveText(["Maria Renard"]);
});

const outages = [
  { address: "**/api/session", what: "la cuenta" },
  { address: /catalog[^/]*\.json$/u, what: "la guía" },
];

for (const [index, { address, what }] of outages.entries()) {
  test(`si el servidor no responde al pedir ${what}, avisa y se recupera sola`, async ({
    page,
  }, { project }) => {
    await signIn(page, profileFor(8 + index, project.name));

    let isDown = true;
    let requests = 0;
    await page.route(address, async (route) => {
      requests += 1;
      await (isDown ? route.fulfill({ status: 503 }) : route.continue());
    });
    await page.reload();

    await expect(page.getByRole("status")).toContainText("Retrying");

    isDown = false;

    await expect(
      page.getByRole("button", { name: "I only have the base game" })
    ).toBeVisible();
    expect(requests).toBeGreaterThan(1);
  });
}
