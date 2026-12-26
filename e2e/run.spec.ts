import { expect, test } from "@playwright/test";
import type { Page, WebSocketRoute } from "@playwright/test";

/** One profile per test and device: the local server keeps them all in memory. */
const signIn = async (page: Page, profile: string) => {
  await page.goto(`/api/test-session?profileId=${profile}`);

  await expect(page.getByRole("button", { name: "Salir" })).toBeVisible();
};

const profileFor = (id: number, project: string) =>
  `7656119${String(Date.now()).slice(-7)}${id}${project === "móvil" ? 1 : 2}0`;

test("un perfil nuevo recibe su próxima run", async ({ page }, { project }) => {
  await signIn(page, profileFor(1, project.name));
  await page.getByRole("button", { name: "Solo tengo el juego base" }).click();

  const run = page.getByRole("region", { name: "Próxima run" });

  await expect(run.getByRole("heading")).toBeVisible();

  await expect(run.getByRole("listitem").first()).toBeVisible();
});

test("al cambiar de cuenta no queda nada de la anterior", async ({ page }, {
  project,
}) => {
  await signIn(page, profileFor(2, project.name));
  await page.getByRole("button", { name: "Solo tengo el juego base" }).click();

  await expect(page.getByRole("region", { name: "Próxima run" })).toBeVisible();

  await page.getByRole("button", { name: "Salir" }).click();

  await expect(
    page.getByRole("link", { name: "Entrar con Steam" })
  ).toBeVisible();

  await signIn(page, profileFor(3, project.name));

  await expect(
    page.getByRole("button", { name: "Solo tengo el juego base" })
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
    page.getByRole("button", { name: "Solo tengo el juego base" })
  ).toBeVisible();
  expect(live).toHaveLength(1);

  await live[0]?.close({ code: 1012 });
  const phone = await context.newPage();
  await phone.goto("/");
  await phone.getByRole("button", { name: "Solo tengo el juego base" }).click();

  await expect(page.getByRole("region", { name: "Próxima run" })).toBeVisible();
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
  await page.getByRole("button", { name: "Solo tengo el juego base" }).click();
  await page.getByLabel("Partida guardada").setInputFiles({
    buffer: Buffer.from(
      JSON.stringify({ KillCount: { BAT1: 40_000 }, UnlockedWeapons: [] })
    ),
    mimeType: "application/json",
    name: "SaveData",
  });
  await page.getByRole("button", { name: "Guardar cambios" }).click();

  await expect(page.getByText("Partida importada.")).toBeVisible();
  await expect
    .poll(async () => {
      const requests = await page.evaluate<unknown[]>("requests");

      return requests.at(-1);
    })
    .toMatchObject({
      request: {
        remaining: { "achievement:Defeat100KEnemies": 60_000 },
      },
      type: "plan",
    });
});
