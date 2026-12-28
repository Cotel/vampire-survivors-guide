import { Effect, Option, Ref, Schema } from "effect";

import { makePlanner } from "#planner";

import * as Protocol from "./Protocol.ts";

const decode = Schema.decodeUnknownEffect(Protocol.Request);

const failed = (
  requestId: number | null,
  message: string
): Protocol.Response => ({
  message,
  requestId,
  type: "failed",
});

/** The worker's side of the protocol: what to answer to each message, if anything. */
export const makeHandler = Effect.gen(function* () {
  const loaded = yield* Ref.make(Option.none<ReturnType<typeof makePlanner>>());

  const load = ({ catalog }: typeof Protocol.Request.cases.load.Type) =>
    Effect.as(
      Ref.set(loaded, Option.some(makePlanner(catalog))),
      Option.none<Protocol.Response>()
    );

  const answer = Effect.fnUntraced(function* ({
    request,
    requestId,
  }: typeof Protocol.Request.cases.plan.Type) {
    const maybePlanner = yield* Ref.get(loaded);
    const response = yield* Option.match(maybePlanner, {
      onNone: () =>
        Effect.succeed(failed(requestId, "The catalog has not been loaded")),
      onSome: (plan) =>
        Effect.try({
          try: (): Protocol.Response => ({
            plan: plan(request),
            requestId,
            type: "planned",
          }),
          catch: () => failed(requestId, "Could not calculate plan"),
        }).pipe(Effect.catch(Effect.succeed)),
    });

    return Option.some(response);
  });

  return Effect.fn("Planner.handle")(
    function* (data: unknown) {
      const message = yield* decode(data);

      return yield* Protocol.Request.match(message, { load, plan: answer });
    },
    Effect.catchTag("SchemaError", () =>
      Effect.succeedSome(failed(null, "Invalid planner request"))
    )
  );
});
