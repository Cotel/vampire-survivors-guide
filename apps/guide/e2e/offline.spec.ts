import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { Array, Effect } from "effect";

import { Ids } from "#domain";
import * as Guide from "#ui/stores/guide.ts";

import {
  breakCommands,
  cutCommands,
  failedInside,
  goalsOf,
  isSave,
  onPhone,
  play,
  readRun,
  serverFailing,
  tickTwo,
  unsaved,
} from "./outage.ts";
import {
  catalog,
  chooseBaseGame,
  profileFor,
  readProgress,
  settled,
  signIn,
  startRun,
} from "./profile.ts";

const phoneRunId = Ids.RunId.make("run-of-the-phone");

const axe = "weapon:axe";
const kingBible = "weapon:king-bible";

const nameOf = (entityId: string) =>
  catalog.entities.find(({ id }) => id === entityId)?.name ?? entityId;

const runOnScreen = (page: Page) =>
  page.getByRole("region", { name: "Run in progress" });

const alertOf = (page: Page) => page.getByRole("alert");

const currentRun = async (page: Page) => {
  const run = await readRun(page);

  if (!run) {
    throw new Error("No run in progress");
  }

  return run;
};

/** The guide does not matter: only whose run it is. */
const startOnPhone = async (page: Page) => {
  await onPhone(page, (api, profileId) =>
    api.StartRun(
      {
        guide: { another: "guide" },
        objectives: [],
        profileId,
        runId: phoneRunId,
      },
      { consistency: "strong" }
    )
  );
};

const discard = async (page: Page) => {
  await page.getByRole("button", { exact: true, name: "Discard" }).click();
  await page.getByRole("button", { name: "Discard it" }).click();
};

const finish = async (page: Page) => {
  await page.getByRole("button", { name: "Finish run" }).click();
  await page.getByRole("button", { name: "I got them all" }).click();
  await page.getByRole("button", { name: "Save result" }).click();
};

for (const { close, id, name } of [
  { close: discard, id: 71, name: "descarte" },
  { close: finish, id: 72, name: "final" },
]) {
  test(`un ${name} que llega tarde no esconde la run que empezó otro dispositivo`, async ({
    page,
  }, { project }) => {
    await play(page, profileFor(id, project.name));
    const { guide, objectives, runId } = await currentRun(page);
    const network = await cutCommands(page);
    await close(page);
    await onPhone(page, (api, profileId) =>
      Effect.gen(function* () {
        yield* name === "final"
          ? api.FinishRun({
              achieved: objectives,
              findings: [],
              profileId,
              runId,
            })
          : api.DiscardRun({ profileId, runId });
        yield* api.StartRun(
          {
            guide: { ...guide, achieved: Array.take(objectives, 1) },
            objectives,
            profileId,
            runId: phoneRunId,
          },
          { consistency: "strong" }
        );
      })
    );

    // The other run is on screen while this one is still being closed.
    const achieved = goalsOf(page).getByRole("checkbox", { checked: true });

    await expect(achieved).toHaveCount(1);

    network.isDown = false;
    await settled(page);

    await expect(achieved).toHaveCount(1);

    const shown = await currentRun(page);

    expect(shown.runId).toBe(phoneRunId);
  });
}

test("un fallo interno del servidor no deja una marca en el limbo", async ({
  page,
}, { project }) => {
  await play(page, profileFor(73, project.name));
  const sent = Array.empty<string>();
  await page.route("**/api/rpc/", async (route) => {
    const body = route.request().postData() ?? "";

    if (!isSave(route) || sent.length > 1) {
      await route.continue();

      return;
    }

    sent.push(/"commandId":"(?<id>[^"]+)"/u.exec(body)?.groups?.id ?? "");
    const requestId = /"id":(?<id>"?[^",}]+"?)/u.exec(body)?.groups?.id ?? "";
    await route.fulfill({
      body: failedInside(requestId),
      contentType: "application/ndjson",
    });
  });
  await goalsOf(page).getByRole("checkbox").first().check();
  await settled(page);

  const saved = await currentRun(page);

  expect(saved.guide.achieved).toHaveLength(1);
  expect(sent).toHaveLength(2);
  expect(Array.dedupe(sent)).toHaveLength(1);
});

for (const { hasFinished, id, name } of [
  { hasFinished: false, id: 74, name: "lo marcado" },
  { hasFinished: true, id: 75, name: "el resultado" },
]) {
  test(`si se rechaza el inicio, dice que ${name} no se guardó y no lo mezcla con la otra run`, async ({
    page,
  }, { project }) => {
    await signIn(page, profileFor(id, project.name));
    await chooseBaseGame(page);
    const network = await cutCommands(page);
    await startRun(page);
    await tickTwo(page);

    if (hasFinished) {
      await finish(page);
    }

    await startOnPhone(page);
    network.isDown = false;

    await expect(alertOf(page)).toContainText(
      "Nothing from the run you started here was saved."
    );
    await expect(page.getByText(unsaved)).toBeHidden();
    await expect(alertOf(page)).toContainText(
      "Nothing from the run you started here was saved."
    );
    await expect(page.getByRole("region", { name: "Run result" })).toBeHidden();
    await expect(runOnScreen(page)).toBeVisible();

    const progress = await readProgress(page);

    expect(progress?.activeRun?.runId).toBe(phoneRunId);
    expect(progress?.activeRun?.guide).toStrictEqual({ another: "guide" });
    expect(progress?.operations).toStrictEqual([]);
  });
}

test("mientras se descarta la run lo dice, y no deja seguir jugándola", async ({
  page,
}, { project }) => {
  await play(page, profileFor(76, project.name));
  const network = await cutCommands(page);
  await discard(page);

  await expect(page.getByText("Discarding this run…")).toBeVisible();
  await expect(page.getByRole("button", { name: "Keep playing" })).toBeHidden();
  await expect(goalsOf(page)).toBeHidden();

  network.isDown = false;
  await settled(page);

  await expect(page.getByRole("region", { name: "Next run" })).toBeVisible();
  await expect(readRun(page)).resolves.toBeNull();
});

test("el rechazo tardío de una run no quita la que se está empezando", async ({
  page,
}, { project }) => {
  await play(page, profileFor(77, project.name));
  const { runId } = await currentRun(page);
  const lost = new Set(["AdaptRun", "StartRun"]);
  await page.route("**/api/rpc/", async (route) => {
    const body = route.request().postData() ?? "";
    await (Array.some([...lost], (tag) => body.includes(tag))
      ? route.abort()
      : route.continue());
  });
  await goalsOf(page).getByRole("checkbox").first().check();
  await onPhone(page, (api, profileId) => api.DiscardRun({ profileId, runId }));

  await expect(page.getByRole("region", { name: "Next run" })).toBeVisible();

  await startRun(page);
  await goalsOf(page).getByRole("checkbox").nth(1).check();
  lost.delete("AdaptRun");

  await expect(alertOf(page)).toContainText("This run is already closed");
  await expect(runOnScreen(page)).toBeVisible();
  await expect(
    goalsOf(page).getByRole("checkbox", { checked: true })
  ).toHaveCount(1);

  lost.clear();
  await page.getByRole("button", { name: "OK" }).click();
  await settled(page);
  const saved = await currentRun(page);

  expect(saved.runId).not.toBe(runId);
  expect(saved.guide.achieved).toHaveLength(1);
});

test("si los dos dispositivos adaptan la run, el plan cuenta con lo que falta en ambos", async ({
  page,
}, { project }) => {
  await play(page, profileFor(78, project.name));
  const network = await cutCommands(page);
  await page
    .getByRole("button", { name: `${nameOf(kingBible)}, needed` })
    .click();
  await page
    .getByRole("button", {
      exact: true,
      name: `I can't get this: ${nameOf(kingBible)}`,
    })
    .click();
  await page.getByLabel("Minute on the game's clock").fill("1");
  await page
    .getByRole("button", { name: "Change the rest of the run" })
    .click();
  const needed = (id: string) =>
    page.getByRole("button", { name: `${nameOf(id)}, needed` });

  await expect(needed(kingBible)).toBeHidden();
  await expect(needed(axe)).toBeVisible();

  const { guide, objectives, runId } = await currentRun(page);
  const isPossible = ({ id }: { readonly id: string }) =>
    id !== axe && id !== `collection:${axe.replace(":", "-")}`;
  await onPhone(page, (api, profileId) =>
    api.AdaptRun({
      guide: {
        ...guide,
        impossible: [axe],
        postponed: [`collection:${axe.replace(":", "-")}`],
        run: {
          ...guide.run,
          goals: guide.run.goals.filter(isPossible),
          weapons: guide.run.weapons.filter(isPossible),
        },
      },
      objectives,
      profileId,
      replaces: guide,
      runId,
    })
  );
  network.isDown = false;
  await settled(page);
  const { guide: saved } = await currentRun(page);

  expect(saved.impossible.toSorted()).toStrictEqual([axe, kingBible]);
  expect(
    saved.run.weapons.filter(({ id }) => id === axe || id === kingBible)
  ).toStrictEqual([]);
  expect(
    Array.intersection(Guide.goalIds(saved), saved.postponed)
  ).toStrictEqual([]);
  await expect(needed(axe)).toBeHidden();
});

test("un rechazo HTTP permanente se enseña como error y no se reintenta", async ({
  page,
}, { project }) => {
  await play(page, profileFor(79, project.name));
  let sent = 0;
  await page.route("**/api/rpc/", async (route) => {
    if (!isSave(route)) {
      await route.continue();

      return;
    }

    sent += 1;
    await route.fulfill({ status: 403 });
  });
  // Not `check`: the refusal may untick it before Playwright looks.
  await goalsOf(page).getByRole("checkbox").first().click();

  await expect(alertOf(page)).toContainText(
    "Reload the page to see what was saved."
  );
  await expect(goalsOf(page).getByRole("checkbox").first()).not.toBeChecked();
  expect(sent).toBe(1);
});

for (const { id, reason } of [
  { id: 80, reason: "Die" },
  { id: 81, reason: "Interrupt" },
] as const) {
  test(`la vista en vivo se reabre sola si el servidor la cierra con ${reason}`, async ({
    page,
  }, { project }) => {
    const views = Array.empty<() => void>();
    await page.routeWebSocket(/api\/rpc/u, (socket) => {
      let requestId = "";
      socket.connectToServer().onMessage((message) => {
        requestId =
          /"requestId":(?<id>"?[^",}]+"?)/u.exec(String(message))?.groups?.id ??
          requestId;
        socket.send(message);
      });
      views.push(() => {
        socket.send(failedInside(requestId, reason));
      });
    });
    await play(page, profileFor(id, project.name));
    const { guide, objectives, runId } = await currentRun(page);
    views.at(-1)?.();

    await expect(page.getByText("No connection.")).toBeVisible();

    await onPhone(page, (api, profileId) =>
      api.AdaptRun({
        guide: { ...guide, achieved: Array.take(objectives, 1) },
        objectives,
        profileId,
        replaces: guide,
        runId,
      })
    );

    await expect(
      goalsOf(page).getByRole("checkbox", { checked: true })
    ).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByText("No connection.")).toBeHidden();
  });
}

test("si el servidor falla mucho rato lo dice, y al volver guarda la run entera", async ({
  page,
}, { project }) => {
  await signIn(page, profileFor(82, project.name));
  await chooseBaseGame(page);
  const server = await breakCommands(page);
  await startRun(page);
  await tickTwo(page);

  await expect(page.getByText(serverFailing)).toBeInViewport({
    timeout: 15_000,
  });

  // Longer than what it used to insist before taking the run away.
  await expect.poll(() => server.sent, { timeout: 30_000 }).toBeGreaterThan(7);
  await expect(alertOf(page)).toBeHidden();
  await expect(
    goalsOf(page).getByRole("checkbox", { checked: true })
  ).toHaveCount(2);

  server.isBroken = false;
  await settled(page);
  const { guide } = await currentRun(page);

  expect(guide.achieved).toHaveLength(2);
});

test("mientras se guarda el resultado no se puede añadir ni quitar nada", async ({
  page,
}, { project }) => {
  await play(page, profileFor(83, project.name));
  await page.getByRole("button", { name: "Finish run" }).click();
  const findings = page.getByRole("region", { name: "Anything else" });
  await findings.getByRole("searchbox").fill("a");
  await findings.getByRole("button").first().click();

  await expect(
    findings.getByRole("button", { name: /^Remove/u })
  ).toBeVisible();

  const network = await cutCommands(page);
  await page.getByRole("button", { name: "Save result" }).click();

  await expect(findings.getByRole("searchbox")).toBeDisabled();
  await expect(findings.locator("button:enabled")).toHaveCount(0);

  network.isDown = false;
  await settled(page);

  await expect(page.getByRole("region", { name: "Next run" })).toBeVisible();
});
