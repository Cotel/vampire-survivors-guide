import { assert, describe, it } from "@effect/vitest";
import { Effect, Schema } from "effect";

import * as Ids from "../src/Ids.ts";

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
