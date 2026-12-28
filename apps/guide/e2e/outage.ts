import { expect } from "@playwright/test";
import type { Page, Route } from "@playwright/test";
import { Array, Effect, Schema } from "effect";

import * as Guide from "#ui/stores/guide.ts";

import {
  chooseBaseGame,
  deviceOf,
  readProgress,
  settled,
  signIn,
  startRun,
} from "./profile.ts";

export const unsaved =
  "Still saving. Keep this page open until the connection is back.";

export const serverFailing =
  "Our server is having problems. We're still trying to save what you did: keep this page open.";

export const goalsOf = (page: Page) =>
  page.getByRole("region", { name: "Goals" });

export const readRun = async (page: Page) => {
  const progress = await readProgress(page);
  const run = progress?.activeRun;

  return run
    ? { ...run, guide: Schema.decodeUnknownSync(Guide.Guide)(run.guide) }
    : null;
};

export const play = async (page: Page, profile: string) => {
  await signIn(page, profile);
  await chooseBaseGame(page);
  await startRun(page);
  await settled(page);
};

export const tickTwo = async (page: Page) => {
  await goalsOf(page).getByRole("checkbox").nth(0).check();
  await goalsOf(page).getByRole("checkbox").nth(1).check();
};

export const isSave = (route: Route) =>
  (route.request().postData() ?? "").includes("AdaptRun");

/** Loses the saves the page sends until told otherwise. Keeps their command ids. */
export const loseSaves = async (page: Page) => {
  const state = { isDown: true, sent: Array.empty<string>() };
  await page.route("**/api/rpc/", async (route) => {
    if (!isSave(route) || !state.isDown) {
      await route.continue();

      return;
    }

    state.sent.push(
      /"commandId":"(?<id>[^"]+)"/u.exec(route.request().postData() ?? "")
        ?.groups?.id ?? ""
    );
    await route.abort();
  });

  return state;
};

/** Longer than the four attempts after which other actions give up. */
export const outlastRetries = async (page: Page, act: () => Promise<void>) => {
  let lost = 0;
  page.on("requestfailed", (request) => {
    lost += request.url().endsWith("/api/rpc/") ? 1 : 0;
  });
  await act();

  await expect.poll(() => lost, { timeout: 20_000 }).toBeGreaterThan(4);
};

type Device = Awaited<ReturnType<typeof deviceOf>>;
type Client = Effect.Success<Device["client"]>;

/** What the player does meanwhile on another device. */
export const onPhone = async <Success, Failure>(
  page: Page,
  act: (
    api: Client,
    profileId: Device["profileId"]
  ) => Effect.Effect<Success, Failure>
) => {
  const { client, profileId } = await deviceOf(page);

  return await Effect.flatMap(client, (api) => act(api, profileId)).pipe(
    Effect.scoped,
    Effect.runPromise
  );
};

/** How the server says that it broke, or that it was stopped halfway. */
const internalFailures = {
  Die: `{"_tag":"Die","defect":"internal error"}`,
  Interrupt: `{"_tag":"Interrupt","fiberId":1}`,
};

export const failedInside = (
  requestId: string,
  reason: keyof typeof internalFailures = "Die"
) =>
  `{"_tag":"Exit","requestId":${requestId},"exit":{"_tag":"Failure","cause":[${internalFailures[reason]}]}}\n`;

/** The server breaks on every command until told otherwise. */
export const breakCommands = async (page: Page) => {
  const server = { isBroken: true, sent: 0 };
  await page.route("**/api/rpc/", async (route) => {
    if (!server.isBroken) {
      await route.continue();

      return;
    }

    server.sent += 1;
    const requestId =
      /"id":(?<id>"?[^",}]+"?)/u.exec(route.request().postData() ?? "")?.groups
        ?.id ?? "";
    await route.fulfill({
      body: failedInside(requestId),
      contentType: "application/ndjson",
    });
  });

  return server;
};

/** Every command the page sends is lost until told otherwise. */
export const cutCommands = async (page: Page) => {
  const network = { isDown: true };
  await page.route("**/api/rpc/", async (route) => {
    await (network.isDown ? route.abort() : route.continue());
  });

  return network;
};
