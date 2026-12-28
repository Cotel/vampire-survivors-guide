import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";

import type { Catalog } from "#catalog";

import {
  diffImport,
  observe,
  pendingImport,
} from "../../src/import/Observation.ts";
import { remainingOf } from "../../src/import/Remaining.ts";
import { parseSave } from "../../src/import/SaveFile.ts";
import type * as Progress from "../../src/Progress.ts";
import {
  arca,
  bindings,
  entity,
  garlic,
  hollowHeart,
  objective,
  secret,
} from "../fixtures.ts";

const confirmed: Progress.Mark = { sources: ["manual"], status: "confirmed" };
const denied: Progress.Mark = { sources: ["manual"], status: "denied" };

const skeletonCounts: Catalog.Binding = {
  counts: { ids: ["SKELETON", "SKELETON2"], list: "KillCount" },
  entryId: "skeletons",
};

/** Bought, or found in a coffin. */
const either = (entryId: string, id: string): Catalog.Binding[] => [
  { entryId, save: { id, list: "BoughtCharacters" } },
  { entryId, save: { id, list: "OpenedCoffins" } },
];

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

  it.effect("adds up the enemies and keeps the ones a goal asks for", () =>
    Effect.gen(function* () {
      const save = yield* parseSave(
        JSON.stringify({
          KillCount: { GHOST: 2, SKELETON: 40 },
          PickupCount: { ROAST: 7, VACUUM: 0 },
          Secrets: [],
        })
      );

      assert.deepStrictEqual(
        observe(save, [...bindings, skeletonCounts]).counters,
        {
          defeated: 42,
          defeatedBy: { SKELETON: 40 },
          found: { ROAST: 7, VACUUM: 0 },
        }
      );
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

  it.effect("reads arcanas, which the game saves as numbers", () =>
    Effect.gen(function* () {
      const save = yield* parseSave('{"UnlockedArcanas":[6,28,99]}');
      const observation = observe(save, [
        {
          entryId: "collection:arcana-sarabande",
          save: { id: "6", list: "UnlockedArcanas" },
        },
        {
          entryId: "collection:darkana-bolero",
          save: { id: "28", list: "UnlockedArcanas" },
        },
      ]);

      assert.deepStrictEqual(observation.present, [
        "collection:arcana-sarabande",
        "collection:darkana-bolero",
      ]);
      assert.deepStrictEqual(observation.unmapped, ["UnlockedArcanas:99"]);
    })
  );

  it.effect("has a character bought or found in a coffin", () =>
    Effect.gen(function* () {
      const save = yield* parseSave(
        '{"BoughtCharacters":["ARCA"],"OpenedCoffins":["PUGNALA"]}'
      );
      const observation = observe(save, [
        ...either(arca, "ARCA"),
        ...either("purchase:pugnala", "PUGNALA"),
        ...either("purchase:porta", "PORTA"),
      ]);

      assert.deepStrictEqual(observation, {
        covered: [arca, "purchase:pugnala", "purchase:porta"],
        present: [arca, "purchase:pugnala"],
        source: "save",
        unmapped: [],
      });
    })
  );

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

describe(pendingImport, () => {
  it("leaves out only what the same source already confirmed", () => {
    const observation: Progress.Observation = {
      counters: { found: {} },
      covered: [garlic, hollowHeart, arca, secret],
      present: [garlic, hollowHeart, arca, secret],
      source: "steam",
      unmapped: ["NEW"],
    };
    const pending = pendingImport(
      {
        marks: {
          [arca]: denied,
          [garlic]: { sources: ["manual", "steam"], status: "confirmed" },
          [hollowHeart]: { sources: ["save"], status: "confirmed" },
        },
      },
      observation
    );

    assert.deepStrictEqual(pending, {
      ...observation,
      present: [hollowHeart, arca, secret],
    });
  });
});

describe(remainingOf, () => {
  const catalog: Pick<Catalog.Catalog, "bindings" | "entities" | "objectives"> =
    {
      bindings: [
        skeletonCounts,
        {
          counts: { ids: ["MS_KAPPA"], list: "KillCount" },
          entryId: "kappa-with-sigma",
        },
        {
          counts: { ids: ["GOLDFINGER"], list: "PickupCount" },
          entryId: "fingers",
        },
      ],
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
        objective(
          "until-ten",
          { metric: "defeat", target: 50 },
          { minMinute: 10 }
        ),
        objective(
          "in-the-tower",
          { metric: "defeat", target: 50 },
          { stages: ["stage:tower"] }
        ),
        objective(
          "skeletons",
          { metric: "defeat", subject: "Skeletons", target: 30 },
          { minMinute: 5, stages: ["stage:forest"] }
        ),
        objective(
          "kappa-with-sigma",
          { metric: "defeat", subject: "Kappa", target: 30 },
          { characters: ["character:sigma"] }
        ),
        objective(
          "fingers",
          { metric: "find", subject: "pickup:finger", target: 5 },
          { stages: ["stage:stair"] }
        ),
      ],
    };

  it("only answers for the goals the totals really count", () => {
    const remaining = remainingOf(
      {
        defeated: 40,
        defeatedBy: { MS_KAPPA: 9, SKELETON: 4, SKELETON2: 6 },
        found: { GOLDFINGER: 2, ROAST: 7 },
      },
      catalog
    );

    assert.deepStrictEqual(remaining, {
      "any-enemy": 60,
      chickens: 0,
      fingers: 3,
      skeletons: 20,
      "until-ten": 10,
    });
  });

  it("leaves out what the save does not say", () => {
    assert.deepStrictEqual(remainingOf({ found: {} }, catalog), {});
    assert.deepStrictEqual(remainingOf(undefined, catalog), {});
  });
});
