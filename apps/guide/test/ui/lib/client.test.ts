import { assert, describe, it } from "@effect/vitest";
import { Effect, Exit, Fiber, Ref } from "effect";
import {
  HttpClientError,
  HttpClientRequest,
  HttpClientResponse,
} from "effect/http";
import { RpcClientError } from "effect/rpc";
import { TestClock } from "effect/testing";

import { resend, resendUntilAnswered } from "#ui/lib/client.ts";
import type * as Failure from "#ui/lib/failure.ts";

const request = HttpClientRequest.post("https://guide.test/api/rpc");

const answeredWith = (status: number) =>
  new RpcClientError.RpcClientError({
    reason: HttpClientError.HttpClientErrorSchema.fromHttpClientError(
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.StatusCodeError({
          request,
          response: HttpClientResponse.fromWeb(
            request,
            new Response(null, { status })
          ),
        }),
      })
    ),
  });

const untilAnswered = resendUntilAnswered(Effect.void);

const forAnHour = Effect.fnUntraced(function* (
  attempt: Effect.Effect<never, Failure.Tagged>,
  send: (
    attempts: Effect.Effect<never, Failure.Tagged>
  ) => Effect.Effect<never, Failure.Tagged> = untilAnswered
) {
  const attempts = yield* Ref.make(0);
  const fiber = yield* Ref.update(attempts, (count) => count + 1).pipe(
    Effect.andThen(attempt),
    send,
    Effect.flip,
    Effect.map(({ _tag }) => _tag),
    Effect.forkScoped
  );
  yield* TestClock.adjust("1 hour");
  const sent = yield* Ref.get(attempts);

  return { fiber, sent };
});

describe("reenviar", () => {
  it.effect.each([
    { name: "con paciencia", send: untilAnswered },
    { name: "unas pocas veces", send: resend },
  ])("un servidor que falla siempre acaba en un error, $name", ({ send }) =>
    Effect.gen(function* () {
      const { fiber, sent } = yield* forAnHour(Effect.die("broken"), send);

      const outcome = yield* Fiber.join(fiber);

      assert.strictEqual(outcome, "ServerFailed");
      assert.isAbove(sent, 1);
    })
  );

  it.effect.each([401, 403, 404, 413])(
    "un rechazo %d no se reintenta",
    (status) =>
      Effect.gen(function* () {
        const { fiber, sent } = yield* forAnHour(
          Effect.fail(answeredWith(status))
        );

        const outcome = yield* Fiber.join(fiber);

        assert.strictEqual(outcome, "RequestRefused");
        assert.strictEqual(sent, 1);
      })
  );

  it.effect.each([408, 429, 502, 503, 504, 522])(
    "un %d pasajero se reenvía sin límite",
    (status) =>
      Effect.gen(function* () {
        const { fiber, sent } = yield* forAnHour(
          Effect.fail(answeredWith(status))
        );

        assert.isUndefined(fiber.pollUnsafe());
        assert.isAbove(sent, 100);
      })
  );

  it.effect("un fallo interno que se arregla no llega a verse", () =>
    Effect.gen(function* () {
      const attempts = yield* Ref.make(0);
      const fiber = yield* Ref.updateAndGet(
        attempts,
        (count) => count + 1
      ).pipe(
        Effect.filterOrElse(
          (count) => count === 4,
          () => Effect.die("broken")
        ),
        untilAnswered,
        Effect.exit,
        Effect.forkScoped
      );
      yield* TestClock.adjust("10 seconds");

      const outcome = yield* Fiber.join(fiber);

      assert.isTrue(Exit.isSuccess(outcome));
    })
  );
});
