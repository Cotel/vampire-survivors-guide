import * as Domain from "@alchemy.run/domain";
import { Headers } from "effect/http";
import { RpcMiddleware } from "effect/rpc";

import type { CurrentActor } from "./CurrentActor.context.ts";

/** There is no session, or it has expired. */
export class Unauthorized extends Domain.Rejection("Unauthorized") {}

export class Session extends RpcMiddleware.Service<
  Session,
  { provides: CurrentActor }
>()("VampireSurvivorsGuide/Session", { error: Unauthorized }) {}

/** For clients that are not browsers, which have no session cookie. */
export const sessionClient = (token: string) =>
  RpcMiddleware.layerClient(Session, ({ request, next }) =>
    next({
      ...request,
      headers: Headers.set(request.headers, "authorization", `Bearer ${token}`),
    })
  );
