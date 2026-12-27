import { Array, DateTime, Effect, Layer, pipe, Ref } from "effect";
import { Base64Url } from "effect/encoding";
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

/** Not a secret: only so that any later change in the answer shows. */
const signatureOf = (read: (field: string) => string) =>
  Base64Url.encode(
    pipe(
      read("signed").split(","),
      Array.map((field) => `${field}:${read(field)}\n`),
      Array.join("")
    )
  );

/**
 * Confirms only what `steamAnswer` signed. It reads the form as PHP does: dots
 * are underscores and the last of a repeated name wins.
 */
export const confirmAnswer = ({
  body,
}: HttpClientRequest.HttpClientRequest) => {
  const text =
    body._tag === "Uint8Array" ? new TextDecoder().decode(body.body) : "";
  const form = new Map(
    Array.map(
      [...new URLSearchParams(text)],
      ([name, value]) => [name.replaceAll(".", "_"), value] as const
    )
  );
  const read = (field: string) => form.get(`openid_${field}`) ?? "";
  const isValid =
    read("ns") === "http://specs.openid.net/auth/2.0" &&
    read("mode") === "check_authentication" &&
    read("sig") === signatureOf(read);

  return new Response(
    `ns:http://specs.openid.net/auth/2.0\nis_valid:${isValid}\n`
  );
};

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

  const answer = new URLSearchParams({
    "openid.assoc_handle": "1234567890",
    "openid.claimed_id": claimedId,
    "openid.identity": claimedId,
    "openid.mode": "id_res",
    "openid.ns": "http://specs.openid.net/auth/2.0",
    "openid.op_endpoint": "https://steamcommunity.com/openid/login",
    "openid.response_nonce": `${second}Z${nonce}`,
    "openid.return_to": returnTo,
    "openid.signed":
      "signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle",
    state: new URL(returnTo).searchParams.get("state") ?? "",
    ...changes,
  });
  answer.set(
    "openid.sig",
    signatureOf((field) => answer.get(`openid.${field}`) ?? "")
  );

  return answer;
});
