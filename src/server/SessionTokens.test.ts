import { assert, describe, it } from "@effect/vitest";
import { Array, Duration, Effect, Option, Redacted } from "effect";
import { TestClock } from "effect/testing";

import { Ids } from "#contracts";

import { layerSecret, SESSION_LENGTH, SessionTokens } from "./SessionTokens.ts";

const player = Ids.ProfileId.make("76561190000000001");
const TestTokens = layerSecret(Redacted.make("a secret only for these tests"));

describe("session tokens", () => {
  it.effect("says whose session it is", () =>
    Effect.gen(function* () {
      const tokens = yield* SessionTokens;
      const token = yield* tokens.sign(player);
      const maybeClaims = yield* tokens.verify(token);

      assert.strictEqual(Option.getOrThrow(maybeClaims).profileId, player);
    }).pipe(Effect.provide(TestTokens))
  );

  it.effect("stops working when it expires", () =>
    Effect.gen(function* () {
      const tokens = yield* SessionTokens;
      const token = yield* tokens.sign(player);
      yield* TestClock.adjust(
        Duration.sum(SESSION_LENGTH, Duration.seconds(1))
      );
      const maybeClaims = yield* tokens.verify(token);

      assert.isTrue(Option.isNone(maybeClaims));
    }).pipe(Effect.provide(TestTokens))
  );

  it.effect("refuses a token signed with another secret or altered", () =>
    Effect.gen(function* () {
      const tokens = yield* SessionTokens;
      const token = yield* tokens.sign(player);
      const foreign = yield* Effect.flatMap(SessionTokens, ({ sign }) =>
        sign(player)
      ).pipe(Effect.provide(layerSecret(Redacted.make("another secret"))));
      const answers = yield* Effect.forEach(
        [foreign, `x${token}`, `${token}.x`, "nonsense", ""],
        tokens.verify
      );

      assert.isTrue(Array.every(answers, Option.isNone));
    }).pipe(Effect.provide(TestTokens))
  );
});
