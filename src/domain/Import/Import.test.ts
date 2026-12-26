import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";

import type { Progress } from "#contracts";

import {
  arca,
  bindings,
  entity,
  garlic,
  hollowHeart,
  objective,
  secret,
} from "../testing/fixtures.ts";
import { diffImport, observe } from "./Observation.ts";
import { remainingOf } from "./Remaining.ts";
import { parseSave } from "./SaveFile.ts";

const confirmed: Progress.Mark = { sources: ["manual"], status: "confirmed" };
const denied: Progress.Mark = { sources: ["manual"], status: "denied" };

describe(parseSave, () => {
  it.effect("keeps the lists it knows and ignores the rest", () =>
    Effect.gen(function* () {
      const save = yield* parseSave(
        JSON.stringify({
          BoughtCharacters: ["ARCA"],
          Coins: 1200,
          checksum: "ignored",
        })
      );

      assert.deepStrictEqual(save, {
        lists: { BoughtCharacters: ["ARCA"] },
        source: "save",
      });
    })
  );

  it.effect("adds up the enemies and keeps each pickup's total", () =>
    Effect.gen(function* () {
      const save = yield* parseSave(
        JSON.stringify({
          KillCount: { BAT1: 40, GHOST: 2 },
          PickupCount: { ROAST: 7, VACUUM: 0 },
          Secrets: [],
        })
      );

      assert.deepStrictEqual(observe(save, bindings).counters, {
        defeated: 42,
        found: { ROAST: 7, VACUUM: 0 },
      });
    })
  );

  it.effect("imports the lists even if the counters are damaged", () =>
    Effect.gen(function* () {
      const save = yield* parseSave(
        JSON.stringify({
          KillCount: "broken",
          PickupCount: { COIN: null, GEM: -3, ROAST: 7 },
          Secrets: ["EXDASH"],
        })
      );

      assert.deepStrictEqual(save, {
        counters: { found: { ROAST: 7 } },
        lists: { Secrets: ["EXDASH"] },
        source: "save",
      });
    })
  );

  it.effect("refuses text that is not JSON", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(parseSave("not a save"));

      assert.strictEqual(error._tag, "SaveUnreadable");
    })
  );

  it.effect("refuses JSON that is not a save", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(parseSave('{"name":"other"}'));

      assert.strictEqual(error._tag, "NotASave");
    })
  );
});

describe(observe, () => {
  it("only covers the lists the save has", () => {
    const observation = observe(
      { lists: { Secrets: ["EXDASH", "UNHEARD_OF"] }, source: "save" },
      bindings
    );

    assert.deepStrictEqual(observation, {
      covered: [secret],
      present: [secret],
      source: "save",
      unmapped: ["Secrets:UNHEARD_OF"],
    });
  });

  it("covers every achievement Steam tracks", () => {
    const observation = observe(
      {
        achievements: {
          achieved: ["GARLIC", "NEW_ONE"],
          tracked: ["GARLIC", "HOLLOW_HEART", "NEW_ONE"],
        },
        source: "steam",
      },
      bindings
    );

    assert.deepStrictEqual(observation, {
      covered: [garlic, hollowHeart],
      present: [garlic],
      source: "steam",
      unmapped: ["NEW_ONE"],
    });
  });
});

describe(diffImport, () => {
  it("separates what is new from what contradicts the player", () => {
    const preview = diffImport(
      { marks: { [arca]: denied, [hollowHeart]: confirmed } },
      {
        covered: [garlic, hollowHeart, arca],
        present: [garlic, arca],
        source: "steam",
        unmapped: [],
      }
    );

    assert.deepStrictEqual(preview, {
      additions: [garlic],
      discrepancies: [
        { entryId: hollowHeart, reason: "missing" },
        { entryId: arca, reason: "denied" },
      ],
      unmapped: [],
    });
  });

  it("says nothing about what the import does not cover", () => {
    const preview = diffImport(
      { marks: { [secret]: confirmed } },
      { covered: [garlic], present: [], source: "steam", unmapped: [] }
    );

    assert.deepStrictEqual(preview.discrepancies, []);
  });
});

describe(remainingOf, () => {
  const catalog = {
    entities: [entity("pickup:chicken", "ROAST"), entity("pickup:pie")],
    objectives: [
      objective("any-enemy", { metric: "defeat", target: 100 }),
      objective("chickens", {
        metric: "find",
        subject: "pickup:chicken",
        target: 5,
      }),
      objective("pies", { metric: "find", subject: "pickup:pie", target: 5 }),
      objective("bats", { metric: "defeat", subject: "bats", target: 100 }),
      objective(
        "with-sigma",
        { metric: "defeat", target: 100 },
        { characters: ["character:sigma"] }
      ),
    ],
  };

  it("only answers for the goals the totals really count", () => {
    const remaining = remainingOf(
      { defeated: 40, found: { ROAST: 7 } },
      catalog
    );

    assert.deepStrictEqual(remaining, { "any-enemy": 60, chickens: 0 });
  });

  it("leaves out what the save does not say", () => {
    assert.deepStrictEqual(remainingOf({ found: {} }, catalog), {});
    assert.deepStrictEqual(remainingOf(undefined, catalog), {});
  });
});
