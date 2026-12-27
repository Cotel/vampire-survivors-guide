import {
  Array,
  Config,
  Context,
  Data,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import { Ids } from "#contracts";

const STEAM_LOGIN = "https://steamcommunity.com/openid/login";
const OPENID = "http://specs.openid.net/auth/2.0";
const ANY_IDENTITY = `${OPENID}/identifier_select`;
const CLAIMED_ID =
  /^https:\/\/steamcommunity\.com\/openid\/id\/(?<steamId>\d{17})$/u;

/** Without these signed, somebody could have changed them on the way. */
const MUST_BE_SIGNED = [
  "op_endpoint",
  "claimed_id",
  "identity",
  "return_to",
  "response_nonce",
  "assoc_handle",
];

/** The answer is not one Steam gave for this sign-in. */
export class SignInRejected extends Data.TaggedError("SignInRejected") {}

export class SignInUnavailable extends Data.TaggedError("SignInUnavailable")<{
  readonly cause: unknown;
}> {}

/** Signs players in with Steam, which speaks OpenID 2.0. */
export class SteamOpenId extends Context.Service<
  SteamOpenId,
  {
    readonly loginUrl: (state: string) => string;
    readonly verify: (options: {
      readonly answer: URLSearchParams;
      readonly state: string;
    }) => Effect.Effect<Ids.ProfileId, SignInRejected | SignInUnavailable>;
  }
>()("VampireSurvivorsGuide/SteamOpenId") {}

const claimedProfile = (answer: URLSearchParams, returnTo: string) => {
  const claimedId = answer.get("openid.claimed_id") ?? "";
  const signed = (answer.get("openid.signed") ?? "").split(",");
  const isForUs =
    answer.get("openid.ns") === OPENID &&
    answer.get("openid.mode") === "id_res" &&
    answer.get("openid.op_endpoint") === STEAM_LOGIN &&
    answer.get("openid.return_to") === returnTo &&
    answer.get("openid.identity") === claimedId &&
    Array.every(MUST_BE_SIGNED, (field) => Array.contains(signed, field));

  return isForUs
    ? Option.flatMap(
        Option.fromNullishOr(CLAIMED_ID.exec(claimedId)?.groups?.steamId),
        Schema.decodeOption(Ids.ProfileId)
      )
    : Option.none();
};

const make = Effect.fn("SteamOpenId.make")(function* (origin: string) {
  const client = yield* HttpClient.HttpClient;
  const returnToOf = (state: string) =>
    `${origin}/api/auth/steam/callback?state=${encodeURIComponent(state)}`;

  const loginUrl = (state: string) => {
    const query = new URLSearchParams({
      "openid.claimed_id": ANY_IDENTITY,
      "openid.identity": ANY_IDENTITY,
      "openid.mode": "checkid_setup",
      "openid.ns": OPENID,
      "openid.realm": origin,
      "openid.return_to": returnToOf(state),
    });

    return `${STEAM_LOGIN}?${query.toString()}`;
  };

  /** Steam accepts each answer once, so a copied one is refused here. */
  const isGenuine = Effect.fn("SteamOpenId.isGenuine")(
    function* (answer: URLSearchParams) {
      const question = new URLSearchParams(answer);
      question.delete("state");
      question.set("openid.mode", "check_authentication");

      const response = yield* client.execute(
        HttpClientRequest.post(STEAM_LOGIN).pipe(
          HttpClientRequest.bodyUrlParams(question)
        )
      );
      const text = yield* HttpClientResponse.filterStatusOk(response).pipe(
        Effect.flatMap((accepted) => accepted.text)
      );

      return Array.contains(text.split("\n"), "is_valid:true");
    },
    Effect.timeout("10 seconds"),
    Effect.mapError((cause) => new SignInUnavailable({ cause }))
  );

  const verify = Effect.fn("SteamOpenId.verify")(function* ({
    answer,
    state,
  }: {
    readonly answer: URLSearchParams;
    readonly state: string;
  }) {
    const maybeProfileId = claimedProfile(answer, returnToOf(state));

    if (Option.isNone(maybeProfileId) || !(yield* isGenuine(answer))) {
      return yield* new SignInRejected();
    }

    return maybeProfileId.value;
  });

  return SteamOpenId.of({ loginUrl, verify });
});

export const layerOrigin = (origin: string) =>
  Layer.effect(SteamOpenId, make(origin));

/** `APP_ORIGIN`: where players open the app, such as `https://example.com`. */
export const layerConfig = Layer.unwrap(
  Effect.map(Config.URL("APP_ORIGIN"), ({ origin }) => layerOrigin(origin))
);
