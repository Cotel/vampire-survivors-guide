import { Array, DateTime, Effect, Layer, Ref } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import type { HttpClientRequest } from "effect/http";

import type { Ids } from "#contracts";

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

/** The query Steam adds when it sends that player back to `returnTo`. */
export const steamAnswer = Effect.fnUntraced(function* ({
  changes = {},
  nonce,
  profileId,
  returnTo,
}: {
  readonly changes?: Readonly<Record<string, string>>;
  readonly nonce: string;
  readonly profileId: Ids.ProfileId;
  readonly returnTo: string;
}) {
  const now = yield* DateTime.now;
  const claimedId = `https://steamcommunity.com/openid/id/${profileId}`;
  const second = DateTime.formatIso(now).slice(0, 19);

  return new URLSearchParams({
    "openid.assoc_handle": "1234567890",
    "openid.claimed_id": claimedId,
    "openid.identity": claimedId,
    "openid.mode": "id_res",
    "openid.ns": "http://specs.openid.net/auth/2.0",
    "openid.op_endpoint": "https://steamcommunity.com/openid/login",
    "openid.response_nonce": `${second}Z${nonce}`,
    "openid.return_to": returnTo,
    "openid.sig": "c2lnbmF0dXJl",
    "openid.signed":
      "signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle",
    state: new URL(returnTo).searchParams.get("state") ?? "",
    ...changes,
  });
});
