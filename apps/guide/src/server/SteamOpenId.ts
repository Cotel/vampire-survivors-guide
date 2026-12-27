import {
  Array,
  Clock,
  Context,
  Data,
  DateTime,
  Duration,
  Effect,
  Layer,
  Option,
  pipe,
  Schema,
} from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import { Ids } from "#contracts";

import { AppOrigin } from "./AppOrigin.ts";

const STEAM_LOGIN = "https://steamcommunity.com/openid/login";
const OPENID = "http://specs.openid.net/auth/2.0";
const ANY_IDENTITY = `${OPENID}/identifier_select`;
const CLAIMED_ID =
  /^https:\/\/steamcommunity\.com\/openid\/id\/(?<steamId>\d{17})$/u;

/** All Steam is known to answer. Only these are read and sent back to it. */
const FIELDS = [
  "ns",
  "mode",
  "op_endpoint",
  "claimed_id",
  "identity",
  "return_to",
  "response_nonce",
  "assoc_handle",
  "signed",
  "sig",
];

/** `return_to` carries the state, so it comes back with the answer. */
const PARAMETERS = [
  "state",
  ...Array.map(FIELDS, (field) => `openid.${field}`),
];

/** Without these signed, somebody could have changed them on the way. */
const MUST_BE_SIGNED = [
  "op_endpoint",
  "claimed_id",
  "identity",
  "return_to",
  "response_nonce",
  "assoc_handle",
];

/** How far from now an answer may be dated, for clocks that disagree. */
const FRESHNESS = Duration.minutes(5);

/** After this long an answer is refused for its date: no need to remember it. */
export const ANSWER_LIFETIME = Duration.times(FRESHNESS, 2);

/** When Steam gave it, and something that makes it unique. */
const NONCE = /^(?<at>\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)[!-~]{1,235}$/u;

/** The answer is not one Steam gave for this sign-in. */
export class SignInRejected extends Data.TaggedError("SignInRejected") {}

export class SignInUnavailable extends Data.TaggedError("SignInUnavailable")<{
  readonly cause: unknown;
}> {}

export interface SteamAnswer {
  /** Never the same twice, so whoever keeps it can refuse a copy. */
  readonly answerId: string;
  readonly profileId: Ids.ProfileId;
}

/** Signs players in with Steam, which speaks OpenID 2.0. */
export class SteamOpenId extends Context.Service<
  SteamOpenId,
  {
    readonly loginUrl: (state: string) => string;
    readonly verify: (options: {
      readonly answer: URLSearchParams;
      readonly state: string;
    }) => Effect.Effect<SteamAnswer, SignInRejected | SignInUnavailable>;
  }
>()("VampireSurvivorsGuide/SteamOpenId") {}

/** Of a repeated name, Steam may read another value than we do. */
const isUnambiguous = (answer: URLSearchParams) =>
  Array.every(PARAMETERS, (name) => answer.getAll(name).length === 1);

const LOGGED_NAMES = 5;
const LOGGED_NAME_LENGTH = 40;

/**
 * If Steam starts signing another field nobody gets in, and this says which.
 * Whoever asks chooses these names, so they are cut and cleaned.
 */
const warnAboutUnknown = Effect.fnUntraced(function* (answer: URLSearchParams) {
  const names = pipe(
    [...answer.keys()],
    Array.filter((name) => !Array.contains(PARAMETERS, name)),
    Array.take(LOGGED_NAMES),
    Array.map((name) =>
      name.slice(0, LOGGED_NAME_LENGTH).replaceAll(/[^\w.:-]/gu, "?")
    )
  );

  if (Array.isReadonlyArrayNonEmpty(names)) {
    yield* Effect.logWarning("Steam answered with unknown fields", names);
  }
});

const claimedProfile = (answer: URLSearchParams, returnTo: string) => {
  const claimedId = answer.get("openid.claimed_id") ?? "";
  const signed = (answer.get("openid.signed") ?? "").split(",");
  const isForUs =
    isUnambiguous(answer) &&
    answer.get("openid.ns") === OPENID &&
    answer.get("openid.mode") === "id_res" &&
    answer.get("openid.op_endpoint") === STEAM_LOGIN &&
    answer.get("openid.return_to") === returnTo &&
    answer.get("openid.identity") === claimedId &&
    Array.every(MUST_BE_SIGNED, (field) => Array.contains(signed, field)) &&
    Array.every(signed, (field) => Array.contains(FIELDS, field));

  return isForUs
    ? Option.flatMap(
        Option.fromNullishOr(CLAIMED_ID.exec(claimedId)?.groups?.steamId),
        Schema.decodeOption(Ids.ProfileId)
      )
    : Option.none();
};

const isFresh = (nonce: string, now: number) =>
  Option.fromNullishOr(NONCE.exec(nonce)?.groups?.at).pipe(
    Option.flatMap(DateTime.make),
    Option.exists(
      (at) =>
        Math.abs(now - DateTime.toEpochMillis(at)) <=
        Duration.toMillis(FRESHNESS)
    )
  );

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

  /** Steam should accept each answer once. Whoever opens the session makes sure. */
  const isGenuine = Effect.fn("SteamOpenId.isGenuine")(
    function* (answer: URLSearchParams) {
      const question = Array.map(FIELDS, (field) => {
        const name = `openid.${field}`;

        return [
          name,
          field === "mode" ? "check_authentication" : (answer.get(name) ?? ""),
        ] as const;
      });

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
    yield* warnAboutUnknown(answer);
    const maybeProfileId = claimedProfile(answer, returnToOf(state));
    const answerId = answer.get("openid.response_nonce") ?? "";
    const now = yield* Clock.currentTimeMillis;

    if (
      Option.isNone(maybeProfileId) ||
      !isFresh(answerId, now) ||
      !(yield* isGenuine(answer))
    ) {
      return yield* new SignInRejected();
    }

    return { answerId, profileId: maybeProfileId.value };
  });

  return SteamOpenId.of({ loginUrl, verify });
});

export const layerOrigin = (origin: string) =>
  Layer.effect(SteamOpenId, make(origin));

/** Reads `APP_ORIGIN`. */
export const layerConfig = Layer.unwrap(Effect.map(AppOrigin, layerOrigin));
