import { readFileSync } from "node:fs";

import type { Page } from "@playwright/test";
import { Array, Effect, Schema } from "effect";
import { FetchHttpClient } from "effect/http";

import { Catalog, Ids } from "#contracts";
import { GuideApi, sessionClient } from "#domain";

export const catalog = Schema.decodeSync(
  Schema.fromJsonString(Catalog.Catalog)
)(readFileSync("data/catalog.json", "utf-8"));

/** Confirms all of `packs` but one goal, for the player signed in there. */
export const confirmAllBut = async (
  page: Page,
  pending: string,
  packs: readonly Catalog.PackId[] = ["base"]
) => {
  const cookies = await page.context().cookies();
  const session = cookies.find(({ name }) => name === "session");
  const { origin } = new URL(page.url());
  const marks = Array.map(
    Array.filter(
      catalog.objectives,
      ({ id, pack }) => packs.includes(pack) && id !== pending
    ),
    ({ id }) => ({ entryId: id, status: "confirmed" as const })
  );
  const response = await page.request.get("/api/session");
  const { profileId } = Schema.decodeUnknownSync(
    Schema.Struct({ profileId: Ids.ProfileId })
  )(await response.json());

  await Effect.gen(function* () {
    const client = yield* GuideApi.clientHttp(`${origin}/api/rpc`);
    yield* client.MarkEntries({ marks, profileId });
    yield* client.ConfigureProfile({
      profileId,
      setup: {
        dlcs: Array.filter(packs, (pack) => pack !== "base"),
        gameVersion: catalog.gameVersion,
        platform: "steam",
      },
    });
  }).pipe(
    Effect.scoped,
    Effect.provide([
      FetchHttpClient.layer,
      sessionClient(session?.value ?? ""),
    ]),
    Effect.runPromise
  );
};
