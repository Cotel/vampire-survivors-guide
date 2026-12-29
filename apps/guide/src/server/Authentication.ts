import * as Domain from "@alchemy.run/domain";
import { Clock, Duration, Effect, Layer, Option } from "effect";
import { RpcSchema } from "effect/rpc";

import { CurrentActor, Session, Unauthorized } from "#domain";

import { Sessions } from "./Sessions.ts";

/**
 * How long a live view may outlive its session. Then it asks again, so
 * signing out also cuts the other tabs and whoever copied the cookie. Shorter
 * means more reads of the database and more reconnections for everyone.
 */
export const LIVE_AUTHORIZATION = Duration.seconds(30);

export const AuthenticationLive = Layer.effect(
  Session,
  Effect.gen(function* () {
    const sessions = yield* Sessions;

    return Effect.fn("Session.authenticate")(function* (
      effect,
      { headers, rpc }
    ) {
      const maybeSession = yield* sessions.find(headers);

      if (Option.isNone(maybeSession)) {
        return yield* new Unauthorized();
      }

      const { expires, profileId } = maybeSession.value;
      const now = yield* Clock.currentTimeMillis;
      const until = Math.min(
        expires,
        now + Duration.toMillis(LIVE_AUTHORIZATION)
      );
      yield* Domain.setExpiry(until);
      const authorized = Effect.provideService(effect, CurrentActor, {
        profileId,
      });

      // `setExpiry` only reaches live views over a WebSocket. Asked for over
      // plain HTTP, the whole view runs in here and would never end.
      return yield* RpcSchema.isStreamSchema(rpc.successSchema)
        ? Effect.timeoutOrElse(authorized, {
            duration: Duration.millis(until - now),
            orElse: () => new Unauthorized(),
          })
        : authorized;
    });
  })
);
