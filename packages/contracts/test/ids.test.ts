import { assert, describe, it } from "@effect/vitest";
import { Effect, Schema } from "effect";

import { Catalog, Ids } from "../src/index.ts";

describe("ProfileId", () => {
  it.effect("accepts a SteamID64", () =>
    Effect.gen(function* () {
      const profileId = yield* Schema.decodeEffect(Ids.ProfileId)(
        "76561190000000001"
      );

      assert.strictEqual(profileId, "76561190000000001");
    })
  );

  it.effect("refuses anything else", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        Schema.decodeEffect(Ids.ProfileId)("miguel")
      );

      assert.strictEqual(error._tag, "SchemaError");
    })
  );
});

describe("EntryId", () => {
  const isMember = Schema.is(
    Schema.Union([Catalog.EntityId, Catalog.ObjectiveId, Catalog.StepId])
  );
  const kinds = [
    ..."character weapon passive arcana darkana relic pickup stage survarot adventure feature".split(
      " "
    ),
    ..."achievement collection secret purchase completed unknown".split(" "),
    "",
  ];
  const slugs = ["magic-wand", "TP_Maria_unlock", "a:b", "a b", "a\n", "ñ", ""];

  it("accepts the same as its three kinds of id", () => {
    for (const kind of kinds) {
      for (const slug of slugs) {
        for (const id of [`${kind}:${slug}`, ` ${kind}:${slug}`, kind + slug]) {
          assert.strictEqual(
            Schema.is(Catalog.EntryId)(id),
            isMember(id),
            JSON.stringify(id)
          );
        }
      }
    }
  });
});
