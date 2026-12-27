import { Effect } from "effect";

import { makeHandler } from "./handler.ts";

const handle = makeHandler();

globalThis.addEventListener("message", ({ data }: MessageEvent<unknown>) => {
  const response = Effect.runSync(handle(data));
  if (response !== null) {
    globalThis.postMessage(response, { transfer: [] });
  }
});

globalThis.addEventListener("messageerror", () => {
  globalThis.postMessage(
    {
      type: "failed",
      requestId: null,
      message: "Could not read planner request",
    },
    { transfer: [] }
  );
});
