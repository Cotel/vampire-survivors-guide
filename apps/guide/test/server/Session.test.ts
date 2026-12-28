import { assert, describe, it } from "@effect/vitest";
import { Array, Duration, Effect, Fiber, Layer } from "effect";
import { Headers } from "effect/http";
import { Rpc, RpcMessage, RpcSchema } from "effect/rpc";
import { TestClock } from "effect/testing";

import { Ids } from "#contracts";
import { GuideApi, Session, Unauthorized } from "#domain";

import { SessionLive } from "../../src/server/Session.ts";
import { Sessions } from "../../src/server/Sessions.ts";

const signedInUntil = (expires: number) =>
  SessionLive.pipe(
    Layer.provide(
      Layer.mock(Sessions, {
        find: () =>
          Effect.succeedSome({
            expires,
            id: "session",
            profileId: Ids.ProfileId.make("76561190000000001"),
          }),
      })
    )
  );

/** What closing a session from another device may take to be noticed. */
const LIMIT = Duration.seconds(30);

const hasSchemas = (rpc: Rpc.Any): rpc is Rpc.AnyWithProps =>
  "successSchema" in rpc;

/** Asks for each over plain HTTP, and none ever ends by itself. */
const startAll = Effect.gen(function* () {
  const authenticate = yield* Session;

  return yield* Effect.forEach(
    Array.filter([...GuideApi.group.requests.values()], hasSchemas),
    Effect.fnUntraced(function* (rpc: Rpc.AnyWithProps) {
      const fiber = yield* Effect.forkScoped(
        authenticate(Effect.never, {
          client: new Rpc.ServerClient(0),
          headers: Headers.empty,
          payload: {},
          remoteParentSpan: undefined,
          requestId: RpcMessage.RequestId("1"),
          rpc,
        }).pipe(Effect.flip)
      );

      return {
        fiber,
        isLive: RpcSchema.isStreamSchema(rpc.successSchema),
        name: rpc._tag,
      };
    })
  );
});

describe("live views over plain HTTP", () => {
  it.effect("all end at the limit, and nothing else does", () =>
    Effect.gen(function* () {
      const calls = yield* startAll;
      const live = Array.filter(calls, ({ isLive }) => isLive);
      const others = Array.filter(calls, ({ isLive }) => !isLive);
      yield* TestClock.adjust(Duration.subtract(LIMIT, Duration.millis(1)));
      const early = Array.filter(
        calls,
        ({ fiber }) => fiber.pollUnsafe() !== undefined
      );
      yield* TestClock.adjust("1 millis");
      const errors = yield* Effect.forEach(live, ({ fiber }) =>
        Fiber.join(fiber)
      );

      assert.sameMembers(
        Array.map(live, ({ name }) => name),
        ["Progress.watch", "Progress.events"]
      );
      assert.lengthOf(early, 0);
      for (const error of errors) {
        assert.instanceOf(error, Unauthorized);
      }
      assert.isNotEmpty(others);
      for (const { fiber } of others) {
        assert.isUndefined(fiber.pollUnsafe());
      }
    }).pipe(
      Effect.scoped,
      Effect.provide(signedInUntil(Number.MAX_SAFE_INTEGER))
    )
  );

  it.effect("end with the session when that comes first", () =>
    Effect.gen(function* () {
      const calls = yield* startAll;
      yield* TestClock.adjust("9999 millis");
      const early = Array.filter(
        calls,
        ({ fiber }) => fiber.pollUnsafe() !== undefined
      );
      yield* TestClock.adjust("1 millis");
      const ended = Array.filter(
        calls,
        ({ fiber }) => fiber.pollUnsafe() !== undefined
      );

      assert.lengthOf(early, 0);
      assert.sameMembers(
        Array.map(ended, ({ name }) => name),
        ["Progress.watch", "Progress.events"]
      );
    }).pipe(Effect.scoped, Effect.provide(signedInUntil(10_000)))
  );
});
