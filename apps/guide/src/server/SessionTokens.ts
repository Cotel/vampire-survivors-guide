import {
  Array,
  Clock,
  Config,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
  Result,
  Schema,
} from "effect";
import { Mac, SecureRandom } from "effect/crypto";
import { Base64Url } from "effect/encoding";

import { Ids } from "#contracts";

export const SESSION_LENGTH = Duration.days(30);

const Claims = Schema.Struct({
  /** Epoch milliseconds. */
  expires: Schema.Int,
  profileId: Ids.ProfileId,
});
export type Claims = typeof Claims.Type;

const ClaimsJson = Schema.fromJsonString(Claims);

const bytesOf = (text: string) => new TextEncoder().encode(text);

/** Signs who a session belongs to, so nobody without the secret can make one. */
export class SessionTokens extends Context.Service<
  SessionTokens,
  {
    readonly sign: (profileId: Ids.ProfileId) => Effect.Effect<string>;
    readonly verify: (token: string) => Effect.Effect<Option.Option<Claims>>;
  }
>()("VampireSurvivorsGuide/SessionTokens") {}

const make = Effect.fn("SessionTokens.make")(function* (
  secret: Redacted.Redacted
) {
  const mac = yield* Mac.Mac;
  const key = yield* Mac.key(Mac.hmacSha256, bytesOf(Redacted.value(secret)));

  const sign = Effect.fn("SessionTokens.sign")(function* (
    profileId: Ids.ProfileId
  ) {
    const now = yield* Clock.currentTimeMillis;
    const json = yield* Schema.encodeEffect(ClaimsJson)({
      expires: now + Duration.toMillis(SESSION_LENGTH),
      profileId,
    });
    const claims = Base64Url.encode(json);
    const signature = yield* mac.sign(key, bytesOf(claims));

    return `${claims}.${Base64Url.encode(signature)}`;
  }, Effect.orDie);

  const verify = Effect.fn("SessionTokens.verify")(function* (token: string) {
    const [claims = "", signature = "", ...rest] = token.split(".");
    const decoded = Result.all([
      Base64Url.decodeString(claims),
      Base64Url.decode(signature),
    ]);

    if (Array.isReadonlyArrayNonEmpty(rest) || Result.isFailure(decoded)) {
      return Option.none<Claims>();
    }

    const [json, tag] = decoded.success;
    const isAuthentic = yield* mac
      .verify(key, tag, bytesOf(claims))
      .pipe(Effect.orElseSucceed(() => false));

    if (!isAuthentic) {
      return Option.none<Claims>();
    }

    const now = yield* Clock.currentTimeMillis;
    const maybeClaims = yield* Effect.option(
      Schema.decodeEffect(ClaimsJson)(json)
    );

    return Option.filter(maybeClaims, ({ expires }) => expires > now);
  });

  return SessionTokens.of({ sign, verify });
});

const CryptoLive = Mac.layerWebCrypto.pipe(
  Layer.provide(SecureRandom.layerWebCrypto)
);

export const layerSecret = (secret: Redacted.Redacted) =>
  Layer.effect(SessionTokens, Effect.orDie(make(secret))).pipe(
    Layer.provide(CryptoLive)
  );

/** `SESSION_SECRET`: at least 32 characters. Changing it signs everyone out. */
const sessionSecret = Config.schema(
  Schema.RedactedFromValue(Schema.String.check(Schema.isMinLength(32))),
  "SESSION_SECRET"
);

export const layerConfig = Layer.unwrap(Effect.map(sessionSecret, layerSecret));
