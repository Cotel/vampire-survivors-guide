import { BrowserSocket } from "@effect/platform-browser";
import { Effect, Layer, Schedule } from "effect";
import { SecureRandom } from "effect/crypto";
import { FetchHttpClient } from "effect/http";
import { Atom } from "effect/reactivity";

import { GuideApi } from "#domain";

import type * as Failure from "./Failure.ts";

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

export const freshId = Effect.gen(function* () {
  const random = yield* SecureRandom.SecureRandom;

  return yield* random.uuidV4();
});
