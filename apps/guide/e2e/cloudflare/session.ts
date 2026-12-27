import { randomUUID } from "node:crypto";

import type { APIRequestContext, Page } from "@playwright/test";
import { request } from "@playwright/test";
import { Effect } from "effect";
import { FetchHttpClient } from "effect/http";

import { Ids } from "#contracts";
import { GuideApi, sessionClient } from "#domain";

import { steamAnswer } from "../../src/server/testing/steam.ts";

/** Only signs sessions of the server these tests start. */
export const SESSION_SECRET = "only for the tests on this computer";

/** `WEB_PORT` lets several copies of the project run these tests at once. */
export const webPort = process.env.WEB_PORT ?? "8788";

export const origin = `http://localhost:${webPort}`;

/** A new player every time: progress outlives the server. */
export const newPlayer = () =>
  Ids.ProfileId.make(
    `7656119${String(Math.floor(Math.random() * 1e10)).padStart(10, "0")}`
  );

/** Where Steam would send that browser back, which has just gone to sign in. */
export const returnFromSteam = async (
  browser: APIRequestContext,
  profileId: Ids.ProfileId,
  server = origin
) => {
  const started = await browser.get(`${server}/api/auth/steam`, {
    maxRedirects: 0,
  });
  const question = new URL(started.headers().location ?? "");
  const answer = await Effect.runPromise(
    steamAnswer({
      nonce: randomUUID(),
      profileId,
      returnTo: question.searchParams.get("openid.return_to") ?? "",
    })
  );

  return `${server}/api/auth/steam/callback?${answer.toString()}`;
};

/** The session cookie of a new device of that player. */
export const cookieOf = async (profileId: Ids.ProfileId, server = origin) => {
  const browser = await request.newContext();
  await browser.get(await returnFromSteam(browser, profileId, server), {
    maxRedirects: 0,
  });
  const { cookies } = await browser.storageState();
  await browser.dispose();

  return cookies.map(({ name, value }) => `${name}=${value}`).join("; ");
};

/** The Api as the device with that cookie sees it, through the web's address. */
export const clientWith = (cookie: string, server = origin) =>
  GuideApi.clientHttp(`${server}/api/rpc`).pipe(
    Effect.provide([FetchHttpClient.layer, sessionClient(cookie)])
  );

export const clientOf = (profileId: Ids.ProfileId, server = origin) =>
  Effect.promise(async () => await cookieOf(profileId, server)).pipe(
    Effect.flatMap((cookie) => clientWith(cookie, server))
  );

/** Comes back from Steam as that player. */
export const signIn = async (page: Page, profileId: Ids.ProfileId) => {
  await page.goto(await returnFromSteam(page.request, profileId));
};
