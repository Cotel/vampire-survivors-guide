import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { Array, Effect, Option, Schema } from "effect";
import { FetchHttpClient } from "effect/http";

import { Catalog, Ids } from "#contracts";
import { GuideApi, sessionClient } from "#domain";

import { catalog } from "./profile.ts";

const maria = "achievement:TP_Maria_unlock";
const packs = new Set<Catalog.PackId>(["base", "castlevania"]);
const strong = { consistency: "strong" } as const;

const { characters = [] } =
  catalog.objectives.find(({ id }) => id === maria)?.run ?? {};
/** Shanoa and Juste, as the app writes them. */
const candidates = Array.map(characters, (id) => {
  const { name, nameEs } = Option.getOrThrow(
    Array.findFirst(catalog.entities, (entity) => entity.id === id)
  );

  return { name: nameEs ?? name, step: Catalog.completedWith(id) };
});

/** Another device of the player signed in there: no screen closes runs yet. */
const deviceOf = async (page: Page) => {
  const cookies = await page.context().cookies();
  const token = cookies.find(({ name }) => name === "session")?.value ?? "";
  const { origin } = new URL(page.url());
  const response = await page.request.get("/api/session");
  const { profileId } = Schema.decodeUnknownSync(
    Schema.Struct({ profileId: Ids.ProfileId })
  )(await response.json());
  const client = GuideApi.clientHttp(`${origin}/api/rpc`).pipe(
    Effect.provide([FetchHttpClient.layer, sessionClient(token)])
  );

  return { client, profileId };
};

test("Maria pide una run con cada personaje, y deshacer devuelve el paso", async ({
  page,
}, { project }) => {
  const suffix = project.name === "móvil" ? "810" : "820";
  await page.goto(
    `/api/test-session?profileId=7656119${String(Date.now()).slice(-7)}${suffix}`
  );
  const { client, profileId } = await deviceOf(page);
  const progressOf = Effect.flatMap(client, (api) =>
    api.Progress.get(profileId)
  );
  await Effect.gen(function* () {
    const api = yield* client;
    yield* api.MarkEntries({
      marks: Array.map(
        Array.filter(
          catalog.objectives,
          ({ id, pack }) => packs.has(pack) && id !== maria
        ),
        ({ id }) => ({ entryId: id, status: "confirmed" as const })
      ),
      profileId,
    });
    yield* api.ConfigureProfile({
      profileId,
      setup: {
        dlcs: ["castlevania"],
        gameVersion: catalog.gameVersion,
        platform: "steam",
      },
    });
  }).pipe(Effect.scoped, Effect.runPromise);

  const heading = page
    .getByRole("region", { name: "Próxima run" })
    .getByRole("heading", { level: 2 });

  await expect(heading).toBeVisible();

  const title = await heading.textContent();
  const first = Option.getOrThrow(
    Array.findFirst(
      candidates,
      ({ name }) => title?.startsWith(`${name} en `) === true
    )
  );
  const other = Option.getOrThrow(
    Array.findFirst(candidates, ({ step }) => step !== first.step)
  );

  const closed = await Effect.gen(function* () {
    const api = yield* client;
    const runId = Ids.RunId.make(`run-${profileId}`);
    yield* api.StartRun({
      guide: null,
      objectives: [first.step],
      profileId,
      runId,
    });
    yield* api.FinishRun(
      { achieved: [first.step], findings: [], profileId, runId },
      strong
    );

    return yield* progressOf;
  }).pipe(Effect.scoped, Effect.runPromise);

  expect(closed?.marks[first.step]?.status).toBe("confirmed");
  expect(closed?.marks[maria]).toBeUndefined();
  await expect(heading).toContainText(`${other.name} en `);

  await page.reload();

  await expect(heading).toContainText(`${other.name} en `);
  await expect(
    page
      .getByRole("region", { name: "Próxima run" })
      .getByRole("region", { name: "Objetivos" })
      .getByRole("listitem")
  ).toHaveText(["Maria Renard"]);

  const undone = await Effect.gen(function* () {
    const api = yield* client;
    yield* api.UndoOperation(
      { operationId: closed?.operations.at(-1)?.operationId ?? "", profileId },
      strong
    );

    return yield* progressOf;
  }).pipe(Effect.scoped, Effect.runPromise);

  expect(undone?.marks[first.step]).toBeUndefined();
  expect(undone?.marks[maria]).toBeUndefined();
  await expect(heading).toContainText(`${first.name} en `);
});
