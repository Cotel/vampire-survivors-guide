import { Array, Effect, Layer, Ref } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import type { HttpClientRequest } from "effect/http";

/** Answers as Steam would, and keeps what it was asked. Nothing leaves the test. */
export const fakeSteam = (
  answer: (request: HttpClientRequest.HttpClientRequest) => Response
) =>
  Effect.gen(function* () {
    const requests = yield* Ref.make<
      readonly HttpClientRequest.HttpClientRequest[]
    >([]);
    const client = HttpClient.make((request) =>
      Ref.update(requests, (seen) => Array.append(seen, request)).pipe(
        Effect.as(HttpClientResponse.fromWeb(request, answer(request)))
      )
    );

    return {
      layer: Layer.succeed(HttpClient.HttpClient, client),
      requests: Ref.get(requests),
    };
  });
