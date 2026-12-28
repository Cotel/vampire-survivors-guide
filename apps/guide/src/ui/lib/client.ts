import { BrowserSocket } from "@effect/platform-browser";
import { Effect, Layer, Schedule } from "effect";
import { SecureRandom } from "effect/crypto";
import { FetchHttpClient, HttpClient } from "effect/http";
import { Atom } from "effect/reactivity";

import { GuideApi } from "#api";

import type * as Failure from "./failure.ts";

/** The browser adds the session cookie to both HTTP and WebSocket by itself. */
const Client = Layer.unwrap(
  Effect.sync(() =>
    GuideApi.layerClientWebSocket(`${window.location.origin}/api/rpc`)
  )
).pipe(Layer.provide(BrowserSocket.layerWebSocketConstructor));

export const runtime = Atom.runtime(
  Client.pipe(
    Layer.provideMerge(
      Layer.mergeAll(FetchHttpClient.layer, SecureRandom.layerWebCrypto)
    )
  )
);

const isConnectionFailure = ({ _tag }: Failure.Tagged) =>
  _tag === "RpcClientError";

/** Resends after a lost connection. The effect must reuse its `commandId`. */
export const resend = <Success, Error extends Failure.Tagged, Requirements>(
  effect: Effect.Effect<Success, Error, Requirements>
): Effect.Effect<Success, Error, Requirements> =>
  Effect.retry(effect, {
    schedule: Schedule.exponential("300 millis"),
    times: 3,
    while: isConnectionFailure,
  });

const patience = Schedule.min([
  Schedule.exponential("300 millis"),
  Schedule.spaced("5 seconds"),
]);

const isUnanswered = ({ _tag }: Failure.Tagged) =>
  _tag === "RpcClientError" || _tag === "TimeoutError";

/**
 * Resends until the server answers. The effect must reuse its `commandId`.
 * The server itself gives up at 10 seconds: past 20, nobody is going to answer.
 */
export const resendUntilAnswered =
  <Delayed>(onDelay: Effect.Effect<Delayed>) =>
  <Success, Error extends Failure.Tagged, Requirements>(
    effect: Effect.Effect<Success, Error, Requirements>
  ) =>
    effect.pipe(
      Effect.timeout("20 seconds"),
      Effect.retry({
        schedule: patience.pipe(Schedule.tap(() => onDelay)),
        while: isUnanswered,
      })
    );

/** True while the server does not answer and the app keeps trying. */
export const isWaitingAtom = Atom.keepAlive(Atom.make(false));

/** For what the app cannot open without: it tries until the server answers. */
export const patiently = (get: Atom.AtomContext) => {
  const setWaiting = (isWaiting: boolean) =>
    Effect.sync(() => {
      get.set(isWaitingAtom, isWaiting);
    });
  const schedule = patience.pipe(Schedule.tap(() => setWaiting(true)));

  return (client: HttpClient.HttpClient) =>
    client.pipe(
      HttpClient.timeout("10 seconds"),
      HttpClient.retryTransient({ schedule }),
      HttpClient.tap(() => setWaiting(false))
    );
};

export const freshId = Effect.gen(function* () {
  const random = yield* SecureRandom.SecureRandom;

  return yield* random.uuidV4();
});
