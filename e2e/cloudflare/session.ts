import type { Page } from "@playwright/test";
import { Effect, Redacted } from "effect";
import { FetchHttpClient } from "effect/http";

import { Ids } from "#contracts";
import { GuideApi, sessionClient } from "#domain";

import { layerSecret, SessionTokens } from "../../src/server/SessionTokens.ts";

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

const tokenFor = (profileId: Ids.ProfileId) =>
  Effect.gen(function* () {
    const tokens = yield* SessionTokens;

    return yield* tokens.sign(profileId);
  }).pipe(Effect.provide(layerSecret(Redacted.make(SESSION_SECRET))));

/** The Api as a device of that player sees it, through the web's address. */
export const clientOf = Effect.fn("clientOf")(function* (
  profileId: Ids.ProfileId,
  server = origin
) {
  const token = yield* tokenFor(profileId);

  return yield* GuideApi.clientHttp(`${server}/api/rpc`).pipe(
    Effect.provide([FetchHttpClient.layer, sessionClient(token)])
  );
});

/** Stands in for signing in with Steam, which needs a real account. */
export const signIn = async (page: Page, profileId: Ids.ProfileId) => {
  const value = await Effect.runPromise(tokenFor(profileId));
  await page.context().addCookies([
    {
      httpOnly: true,
      name: "session",
      sameSite: "Strict",
      url: origin,
      value,
    },
  ]);
  await page.goto("/");
};
