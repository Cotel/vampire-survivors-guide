import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Redacted } from "effect";

import { Ids } from "#contracts";
import { AchievementSource } from "#domain";

import { layerKey } from "../../src/server/SteamWebApi.ts";
import { fakeSteam } from "./steam.ts";

const player = Ids.ProfileId.make("76561190000000001");
const apiKey = "not-a-real-key";

const readWith = (answer: () => Response) =>
  Effect.gen(function* () {
    const steam = yield* fakeSteam(answer);
    const outcome = yield* Effect.flatMap(AchievementSource, ({ read }) =>
      read(player)
    ).pipe(
      Effect.provide(
        layerKey(Redacted.make(apiKey)).pipe(Layer.provide(steam.layer))
      ),
      Effect.result
    );
    const requests = yield* steam.requests;

    return { outcome, requests };
  });

describe("Steam achievements", () => {
  it.effect("tells the achieved ones from the ones it tracks", () =>
    Effect.gen(function* () {
      const { outcome, requests } = yield* readWith(() =>
        Response.json({
          playerstats: {
            achievements: [
              { achieved: 1, apiname: "GARLIC", unlocktime: 1 },
              { achieved: 0, apiname: "HOLLOW_HEART", unlocktime: 0 },
            ],
            gameName: "Vampire Survivors",
            steamID: player,
            success: true,
          },
        })
      );

      assert.deepStrictEqual(outcome._tag === "Success" && outcome.success, {
        achieved: ["GARLIC"],
        tracked: ["GARLIC", "HOLLOW_HEART"],
      });
      assert.strictEqual(requests[0]?.headers["x-webapi-key"], apiKey);
      assert.notInclude(JSON.stringify(requests[0]?.urlParams), apiKey);
    })
  );

  it.effect("says when the profile is private", () =>
    Effect.gen(function* () {
      const { outcome } = yield* readWith(() =>
        Response.json(
          { playerstats: { error: "Profile is not public", success: false } },
          { status: 403 }
        )
      );

      assert.strictEqual(
        outcome._tag === "Failure" && outcome.failure._tag,
        "SteamProfilePrivate"
      );
    })
  );

  it.effect("treats a rejected key as Steam not being available", () =>
    Effect.gen(function* () {
      const { outcome } = yield* readWith(
        () => new Response("<html>Forbidden</html>", { status: 403 })
      );

      assert.strictEqual(
        outcome._tag === "Failure" && outcome.failure._tag,
        "SteamUnavailable"
      );
    })
  );
});
