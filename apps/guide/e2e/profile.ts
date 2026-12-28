import { readFileSync } from "node:fs";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { Array, Effect, Schema } from "effect";
import { FetchHttpClient } from "effect/http";

import { Catalog } from "#catalog";
import { GuideApi, Ids, sessionClient } from "#domain";

import { signIn as comeBackFromSteam } from "./cloudflare/session.ts";

export const catalog = Schema.decodeSync(
  Schema.fromJsonString(Catalog.Catalog)
)(readFileSync("data/catalog.json", "utf-8"));

/** One profile per test and device: the server keeps them all. */
export const profileFor = (id: number, project: string) =>
  `7656119${String(Date.now()).slice(-7)}${String(id).padStart(2, "0")}${project === "móvil" ? 1 : 2}`;

/**
 * While the page says that it is busy it is slow, not wrong: only the limit of
 * the whole test counts. Whatever goes wrong meanwhile has to be on screen.
 */
export const settled = async (page: Page) => {
  const busy = page
    .getByRole("status")
    .or(page.getByRole("button"))
    .filter({ hasText: /…$|keep this page open/iu });

  await expect(page.getByRole("main").filter({ hasNot: busy })).toBeVisible({
    timeout: 0,
  });
  await expect(page.getByRole("alert")).toBeHidden();
};

export const signIn = async (page: Page, profile: string) => {
  await comeBackFromSteam(page, Ids.ProfileId.make(profile));
  await settled(page);

  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
};

export const openSection = async (page: Page, name: string) => {
  await page
    .getByRole("navigation", { name: "Sections" })
    .getByRole("link", { name })
    .click();
};

/** The first set-up reads Steam by itself: it ends in the review of what it found. */
export const chooseBaseGame = async (page: Page) => {
  await page.getByRole("button", { name: "I only have the base game" }).click();
  await settled(page);

  await expect(
    page.getByRole("region", { name: "Review the import" })
  ).toBeVisible();
};

/** Another device of the player signed in there. */
export const deviceOf = async (page: Page) => {
  const cookies = await page.context().cookies();
  const cookie = cookies
    .map(({ name, value }) => `${name}=${value}`)
    .join("; ");
  const { origin } = new URL(page.url());
  const response = await page.request.get("/api/session");
  const { profileId } = Schema.decodeUnknownSync(
    Schema.Struct({ profileId: Ids.ProfileId })
  )(await response.json());
  const client = GuideApi.clientHttp(`${origin}/api/rpc`).pipe(
    Effect.provide([FetchHttpClient.layer, sessionClient(cookie)])
  );

  return { client, profileId };
};

export const readProgress = async (page: Page) => {
  const { client, profileId } = await deviceOf(page);

  return await Effect.flatMap(client, (api) =>
    api.Progress.get(profileId)
  ).pipe(Effect.scoped, Effect.runPromise);
};

export const startRun = async (page: Page) => {
  await openSection(page, "Run");
  await page.getByRole("button", { exact: true, name: "Start" }).click();

  await expect(
    page.getByRole("region", { name: "Run in progress" })
  ).toBeVisible();
};

/** Confirms all of `packs` but one goal, for the player signed in there. */
export const confirmAllBut = async (
  page: Page,
  pending: string,
  packs: readonly Catalog.PackId[] = ["base"]
) => {
  const { client, profileId } = await deviceOf(page);
  const marks = Array.map(
    Array.filter(
      catalog.objectives,
      ({ id, pack }) => packs.includes(pack) && id !== pending
    ),
    ({ id }) => ({ entryId: id, status: "confirmed" as const })
  );
  await Effect.gen(function* () {
    const api = yield* client;
    yield* api.MarkEntries({ marks, profileId });
    yield* api.ConfigureProfile({
      profileId,
      setup: {
        dlcs: Array.filter(packs, (pack) => pack !== "base"),
        gameVersion: catalog.gameVersion,
        platform: "steam",
      },
    });
  }).pipe(Effect.scoped, Effect.runPromise);
};
