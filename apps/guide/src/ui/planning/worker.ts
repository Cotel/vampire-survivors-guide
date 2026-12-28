import { Effect, Option } from "effect";

import { makeHandler } from "./handler.ts";
import type * as Protocol from "./Protocol.ts";

const send = (response: Protocol.Response) => {
  globalThis.postMessage(response, { transfer: [] });
};

const handle = Effect.runSync(makeHandler);

globalThis.addEventListener("message", ({ data }: MessageEvent<unknown>) => {
  Option.map(Effect.runSync(handle(data)), send);
});

globalThis.addEventListener("messageerror", () => {
  send({
    message: "Could not read planner request",
    requestId: null,
    type: "failed",
  });
});
