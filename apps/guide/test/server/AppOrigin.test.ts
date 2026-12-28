import { assert, describe, it } from "@effect/vitest";
import { ConfigProvider, Effect } from "effect";

import { AppOrigin } from "../../src/server/AppOrigin.ts";

const read = (address: string) =>
  AppOrigin.parse(ConfigProvider.fromUnknown({ APP_ORIGIN: address }));

describe("APP_ORIGIN", () => {
  it.effect("is https, or http on this computer", () =>
    Effect.gen(function* () {
      const origins = yield* Effect.forEach(
        [
          "https://guide.test",
          "https://guide.lan:9443",
          "http://localhost:8788",
        ],
        read
      );

      assert.deepStrictEqual(origins, [
        "https://guide.test",
        "https://guide.lan:9443",
        "http://localhost:8788",
      ]);
    })
  );

  it.effect("is nothing else", () =>
    Effect.gen(function* () {
      const errors = yield* Effect.forEach(
        [
          "data:x",
          "file:///guide",
          "ftp://guide.test",
          "http://guide.test",
          "http://localhost.guide.test",
          "guide",
        ],
        (address) => Effect.flip(read(address))
      );

      for (const { _tag } of errors) {
        assert.strictEqual(_tag, "ConfigError");
      }
    })
  );
});
