import { BrowserSocket } from "@effect/platform-browser";
import { Cause, Data, Effect, Layer, Predicate, Schedule } from "effect";
import { SecureRandom } from "effect/crypto";
import { FetchHttpClient, HttpClient, HttpClientError } from "effect/http";
import { Atom } from "effect/reactivity";
import { RpcClientError } from "effect/rpc";

import { GuideApi } from "#api";

import type * as Failure from "./failure.ts";

/** The browser adds the session cookie to both HTTP and WebSocket by itself. */
const Client = Layer.unwrap(
  Effect.sync(() =>
    GuideApi.layerClientWebSocket(`${window.location.origin}/api/rpc`)
  )
).pipe(
  Layer.provide([
    BrowserSocket.layerWebSocketConstructor,
    // Without this, a refusal of the web server looks like an answer cut short.
    Layer.effect(
      HttpClient.HttpClient,
      Effect.map(HttpClient.HttpClient, HttpClient.filterStatusOk)
    ).pipe(Layer.provide(FetchHttpClient.layer)),
  ])
);

export const runtime = Atom.runtime(
  Client.pipe(
    Layer.provideMerge(
      Layer.mergeAll(FetchHttpClient.layer, SecureRandom.layerWebCrypto)
    )
  )
);

/** It broke inside. Nobody knows whether it was saved, and it may pass. */
export class ServerFailed extends Data.TaggedError("ServerFailed") {}

/** Sending it again would end the same way. */
export class RequestRefused extends Data.TaggedError("RequestRefused") {}

const temporaryRefusals: ReadonlySet<number> = new Set([408, 425, 429]);

const statusOf = (failure: Failure.Tagged) =>
  failure instanceof RpcClientError.RpcClientError &&
  failure.reason.cause instanceof HttpClientError.StatusCodeError
    ? failure.reason.cause.response.status
    : 0;

/** A server that says no, or breaks, is not one that cannot be reached. */
const judge = <Failed extends Failure.Tagged>(failure: Failed) => {
  const status = statusOf(failure);

  if (status === 500) {
    return new ServerFailed();
  }

  return status >= 400 && status < 500 && !temporaryRefusals.has(status)
    ? new RequestRefused()
    : failure;
};

/** Gives every way of failing of the server a name, so that it can be retried. */
export const withVerdict = <
  Success,
  Error extends Failure.Tagged,
  Requirements,
>(
  effect: Effect.Effect<Success, Error, Requirements>
) =>
  effect.pipe(
    Effect.mapError(judge),
    // A server stopped halfway interrupts. Whoever stops waiting here skips this.
    Effect.catchCauseIf(Predicate.not(Cause.hasFails), () =>
      Effect.fail(new ServerFailed())
    )
  );

const isServerFailure = ({ _tag }: Failure.Tagged) => _tag === "ServerFailed";

const mayPass = (error: Failure.Tagged) =>
  error._tag === "RpcClientError" || isServerFailure(error);

/** Resends after a lost connection. The effect must reuse its `commandId`. */
export const resend = <Success, Error extends Failure.Tagged, Requirements>(
  effect: Effect.Effect<Success, Error, Requirements>
) =>
  Effect.retry(withVerdict(effect), {
    schedule: Schedule.exponential("300 millis"),
    times: 3,
    while: mayPass,
  });

const patience = Schedule.min([
  Schedule.exponential("300 millis"),
  Schedule.spaced("5 seconds"),
]);

const isUnanswered = ({ _tag }: Failure.Tagged) =>
  _tag === "RpcClientError" || _tag === "TimeoutError";

/** Why the server has not said yet that it has something. */
export type Delay = "Failing" | "Unanswered";

/** Some 5 seconds breaking: it is not going to pass at once. */
const MANY_FAILURES = 5;

/**
 * Resends until the server answers. The effect must reuse its `commandId`.
 * The server itself gives up at 10 seconds: past 20, nobody is going to answer.
 * One that breaks may have saved it or not: only insisting finds out.
 */
export const resendUntilAnswered =
  <Delayed>(onDelay: (delay: Delay) => Effect.Effect<Delayed>) =>
  <Success, Error extends Failure.Tagged, Requirements>(
    effect: Effect.Effect<Success, Error, Requirements>
  ) =>
    withVerdict(effect).pipe(
      Effect.timeout("20 seconds"),
      Effect.retry({
        schedule: patience.pipe(
          Schedule.tap(({ attempt }) =>
            onDelay(attempt < MANY_FAILURES ? "Unanswered" : "Failing")
          )
        ),
        while: isServerFailure,
      }),
      Effect.retry({
        schedule: patience.pipe(Schedule.tap(() => onDelay("Unanswered"))),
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
