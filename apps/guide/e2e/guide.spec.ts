import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { Array, Effect } from "effect";

import {
  catalog,
  chooseBaseGame,
  confirmAllBut,
  deviceOf,
  openSection,
  profileFor,
  signIn,
} from "./profile.ts";

const failures = [
  {
    reason: "Rejected",
    text: "Steam couldn't confirm your sign-in. Please try again.",
  },
  {
    reason: "Unavailable",
    text: "Signing in isn't working right now. Please try again in a few minutes.",
  },
];

for (const { reason, text } of failures) {
  test(`si la entrada con Steam acaba en ${reason}, lo explica y deja reintentar`, async ({
    page,
  }) => {
    await page.goto(`/?signIn=${reason}`);

    await expect(page.getByRole("alert")).toHaveText(text);
    await expect(page.locator("body")).not.toContainText(reason);
    await expect(page).toHaveURL("/");
    await expect(
      page.getByRole("link", { name: "Sign in with Steam" })
    ).toHaveAttribute("href", "/api/auth/steam");

    await page.reload();

    await expect(
      page.getByRole("link", { name: "Sign in with Steam" })
    ).toBeVisible();
    await expect(page.getByRole("alert")).toBeHidden();
  });
}

for (const reason of ["nonsense", "__proto__", "constructor"]) {
  test(`un motivo desconocido como ${reason} deja entrar sin avisar de nada`, async ({
    page,
  }) => {
    await page.goto(`/?signIn=${reason}`);

    await expect(
      page.getByRole("link", { name: "Sign in with Steam" })
    ).toBeVisible();
    await expect(page.getByRole("alert")).toBeHidden();
    await expect(page).toHaveURL("/");
  });
}

const startRun = async (page: Page) => {
  await openSection(page, "Run");
  await page.getByRole("button", { exact: true, name: "Start" }).click();

  await expect(
    page.getByRole("region", { name: "Run in progress" })
  ).toBeVisible();
};

test("la cabecera no se mueve cuando llega el recuento", async ({ page }, {
  project,
}) => {
  await signIn(page, profileFor(26, project.name));
  const header = page.getByRole("banner");
  const sections = page.getByRole("navigation", { name: "Sections" });
  const count = header.getByText(/^\d+\/\d+$/u);

  await expect(count).toBeHidden();

  const before = [await header.boundingBox(), await sections.boundingBox()];
  await chooseBaseGame(page);

  await expect(count).toBeVisible();
  expect([
    await header.boundingBox(),
    await sections.boundingBox(),
  ]).toStrictEqual(before);
});

test("empieza una run, la recupera al recargar, la cierra y la deshace", async ({
  page,
}, { project }) => {
  await signIn(page, profileFor(20, project.name));
  await chooseBaseGame(page);
  await startRun(page);

  const active = page.getByRole("region", { name: "Run in progress" });
  const goal = active
    .getByRole("region", { name: "Goals" })
    .getByRole("checkbox")
    .first();
  await goal.check();

  await expect(page.getByText("Saving…")).toBeHidden();

  await page.reload();

  await expect(goal).toBeChecked();

  await page.getByRole("button", { name: "Finish run" }).click();
  const result = page.getByRole("region", { name: "Run result" });

  // What was ticked while playing is a hint, never the answer.
  await expect(result.getByText("Ticked while playing")).toHaveCount(1);
  await expect(result.getByRole("checkbox", { checked: true })).toHaveCount(0);

  const amount = await result.getByRole("checkbox").count();
  await page.getByRole("button", { name: "I got them all" }).click();

  await expect(result.getByRole("checkbox", { checked: true })).toHaveCount(
    amount
  );

  await page.getByRole("button", { name: "Save result" }).click();

  await expect(page.getByRole("region", { name: "Next run" })).toBeVisible();

  await openSection(page, "Progress");
  const latest = page
    .getByRole("region", { name: "Latest changes" })
    .getByRole("listitem")
    .first();

  await expect(latest).toContainText("Run");
  await expect(latest).toContainText("confirmed");

  await latest.getByRole("button", { name: "Undo" }).click();

  await expect(latest).toContainText("undone");
});

test("deshacer un cambio que el servidor ya no guarda dice que es tarde", async ({
  page,
}, { project }) => {
  await signIn(page, profileFor(27, project.name));
  await chooseBaseGame(page);
  await startRun(page);
  await page.getByRole("button", { name: "Finish run" }).click();
  await page.getByRole("button", { name: "I got them all" }).click();
  await page.getByRole("button", { name: "Save result" }).click();

  await expect(page.getByRole("region", { name: "Next run" })).toBeVisible();

  await openSection(page, "Progress");
  // As if the page were behind: the server is asked for a change it dropped.
  await page.route("**/api/rpc/", async (route) => {
    const body = route.request().postData() ?? "";
    await route.continue({
      postData: body.replace(
        /"operationId":"[^"]+"/u,
        '"operationId":"dropped"'
      ),
    });
  });
  const changes = page.getByRole("region", { name: "Latest changes" });
  await changes.getByRole("button", { name: "Undo" }).first().click();

  await expect(changes.getByRole("alert")).toHaveText(
    "This change is too old to undo."
  );
});

test("marcar dos objetivos seguidos guarda los dos y deja de avisar", async ({
  page,
}, { project }) => {
  await signIn(page, profileFor(25, project.name));
  await chooseBaseGame(page);
  await startRun(page);

  await expect(page.getByText("Saving…")).toBeHidden();

  const held = Promise.withResolvers<null>();
  await page.route("**/api/rpc/", async (route) => {
    await held.promise;
    await route.continue();
  });
  const goals = page.getByRole("region", { name: "Goals" });
  const ticks = goals.getByRole("checkbox");
  await ticks.nth(0).check();
  await ticks.nth(1).check();

  await expect(page.getByText("Saving…")).toBeVisible();

  held.resolve(null);

  await expect(page.getByText("Saving…")).toBeHidden();

  await page.reload();

  await expect(goals.getByRole("checkbox", { checked: true })).toHaveCount(2);
});

test("descartar una run pide confirmación y no guarda nada", async ({ page }, {
  project,
}) => {
  await signIn(page, profileFor(21, project.name));
  await chooseBaseGame(page);
  await startRun(page);
  await page.getByRole("button", { exact: true, name: "Discard" }).click();
  await page.getByRole("button", { name: "Keep playing" }).click();

  await expect(
    page.getByRole("region", { name: "Run in progress" })
  ).toBeVisible();

  await page.getByRole("button", { exact: true, name: "Discard" }).click();
  await page.getByRole("button", { name: "Discard it" }).click();

  await expect(page.getByRole("region", { name: "Next run" })).toBeVisible();

  await openSection(page, "Progress");

  await expect(
    page.getByRole("region", { name: "All your goals" })
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Latest changes" })
  ).toBeHidden();
});

test("si algo no se puede conseguir, cambia el resto y sigue en marcha", async ({
  page,
}, { project }) => {
  await signIn(page, profileFor(22, project.name));
  await chooseBaseGame(page);
  await startRun(page);

  const active = page.getByRole("region", { name: "Run in progress" });
  await active
    .getByRole("region", { name: "Goals" })
    .getByRole("button", { name: "I can't get this: " })
    .first()
    .click();
  await active.getByLabel("Minute on the game's clock").fill("3");
  await active
    .getByRole("button", { name: "Change the rest of the run" })
    .click();

  await expect(
    active.getByRole("region", { name: "Left for another run" })
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Finish run" })).toBeEnabled();
});

test("la pregunta avisa mientras guarda y admite no saberlo", async ({ page }, {
  project,
}) => {
  await signIn(page, profileFor(23, project.name));
  await confirmAllBut(page, "achievement:TP_Maria_unlock", [
    "base",
    "castlevania",
  ]);
  const question = page.getByRole("region", { name: "Question" });

  await expect(question).toBeVisible();

  const first = await question.getByRole("paragraph").textContent();
  await question.getByRole("button", { name: "I don't know" }).click();

  await expect(question.getByText(first ?? "", { exact: true })).toBeHidden();
  await expect(page.getByRole("region", { name: "Next run" })).toBeVisible();

  await page.reload();

  await expect(question).toBeVisible();

  const held = Promise.withResolvers<null>();
  await page.route("**/api/rpc/", async (route) => {
    await held.promise;
    await route.continue();
  });
  await question.getByRole("button", { exact: true, name: "Yes" }).click();

  await expect(page.getByText("Saving…")).toBeVisible();
  await expect(
    question.getByRole("button", { exact: true, name: "Yes" })
  ).toBeDisabled();

  held.resolve(null);

  await expect(page.getByText("Saving…")).toBeHidden();
  await expect(question.getByText(first ?? "", { exact: true })).toBeHidden();
});

test("caben más de seis objetos y las evoluciones enseñan sus ingredientes", async ({
  page,
}, { project }) => {
  await signIn(page, profileFor(24, project.name));
  const { client, profileId } = await deviceOf(page);
  const early = Array.filter(
    catalog.objectives,
    ({ order, pack }) => pack === "base" && order < 150
  );
  await Effect.gen(function* () {
    const api = yield* client;
    yield* api.MarkEntries({
      marks: Array.map(early, ({ id }) => ({
        entryId: id,
        status: "confirmed" as const,
      })),
      profileId,
    });
    yield* api.ConfigureProfile({
      profileId,
      setup: {
        dlcs: [],
        gameVersion: catalog.gameVersion,
        platform: "steam",
      },
    });
  }).pipe(Effect.scoped, Effect.runPromise);

  const run = page.getByRole("region", { name: "Next run" });
  const passives = run
    .getByRole("region", { name: /^(?:Passives|On the map)/u })
    .getByRole("button");

  await expect(run).toBeVisible();
  expect(await passives.count()).toBeGreaterThan(6);
  await expect(passives.last()).toBeVisible();

  const evolution = run
    .getByRole("region", { name: "Evolutions" })
    .getByRole("listitem")
    .filter({ hasText: "Bloody Tear" })
    .first();

  await expect(evolution).toBeVisible();
  await expect(evolution).toContainText("Whip");
  await expect(evolution).toContainText("Hollow Heart");

  const isTooWide = await page.evaluate<boolean>(
    "document.documentElement.scrollWidth > innerWidth"
  );

  expect(isTooWide).toBeFalsy();
});
