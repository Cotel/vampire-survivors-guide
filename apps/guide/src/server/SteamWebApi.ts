import {
  Array,
  Config,
  Data,
  Effect,
  Layer,
  Option,
  Redacted,
  Schema,
} from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";

import type { Ids } from "#contracts";
import {
  AchievementSource,
  SteamProfilePrivate,
  SteamUnavailable,
} from "#domain";

const VAMPIRE_SURVIVORS = "1794680";
const ACHIEVEMENTS_URL =
  "https://api.steampowered.com/ISteamUserStats/GetPlayerAchievements/v1/";

const Achievements = Schema.Struct({
  playerstats: Schema.Struct({
    achievements: Schema.Array(
      Schema.Struct({ achieved: Schema.Int, apiname: Schema.String })
    ),
    success: Schema.Literal(true),
  }),
});

const Refusal = Schema.Struct({
  playerstats: Schema.Struct({
    error: Schema.String,
    success: Schema.Literal(false),
  }),
});

const nameOf = ({ apiname }: { readonly apiname: string }) => apiname;

const Answer = Schema.fromJsonString(Schema.Union([Achievements, Refusal]));

/** Never carries the answer: a refusal page could repeat the key. */
class UnexpectedAnswer extends Data.TaggedError("UnexpectedAnswer")<{
  readonly status: number;
}> {}

const make = Effect.fn("SteamWebApi.make")(function* (
  apiKey: Redacted.Redacted
) {
  const client = (yield* HttpClient.HttpClient).pipe(
    HttpClient.retryTransient({ times: 2 })
  );

  const ask = Effect.fn("SteamWebApi.ask")(function* (
    profileId: Ids.ProfileId
  ) {
    const response = yield* client.execute(
      HttpClientRequest.get(ACHIEVEMENTS_URL).pipe(
        HttpClientRequest.setUrlParams({
          appid: VAMPIRE_SURVIVORS,
          steamid: profileId,
        }),
        // A header stays out of the addresses that proxies and traces keep.
        HttpClientRequest.setHeader("x-webapi-key", Redacted.value(apiKey))
      )
    );
    const text = yield* response.text;
    const maybeAnswer = Schema.decodeOption(Answer)(text);

    if (Option.isNone(maybeAnswer)) {
      return yield* new UnexpectedAnswer({ status: response.status });
    }

    return maybeAnswer.value.playerstats;
  });

  const read = Effect.fn("SteamWebApi.read")(function* (
    profileId: Ids.ProfileId
  ) {
    const stats = yield* ask(profileId).pipe(
      Effect.timeout("10 seconds"),
      Effect.tapError((error) =>
        Effect.logWarning("Steam gave no achievements", error._tag, {
          status: error._tag === "UnexpectedAnswer" ? error.status : null,
        })
      ),
      Effect.mapError(() => new SteamUnavailable())
    );

    if (!stats.success) {
      return stats.error === "Profile is not public"
        ? yield* new SteamProfilePrivate()
        : yield* new SteamUnavailable();
    }

    return {
      achieved: Array.map(
        Array.filter(stats.achievements, ({ achieved }) => achieved === 1),
        nameOf
      ),
      tracked: Array.map(stats.achievements, nameOf),
    };
  });

  return AchievementSource.of({ read });
});

export const layerKey = (apiKey: Redacted.Redacted) =>
  Layer.effect(AchievementSource, make(apiKey));

/** `STEAM_WEB_API_KEY`: only the server ever sees it. */
export const layerConfig = Layer.unwrap(
  Effect.map(Config.Redacted("STEAM_WEB_API_KEY"), layerKey)
);
