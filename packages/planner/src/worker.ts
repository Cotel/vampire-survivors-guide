import { makeHandler } from "./handler.ts";

const handle = makeHandler();

globalThis.addEventListener("message", ({ data }: MessageEvent<unknown>) => {
  const response = handle(data);
  if (response !== null) {
    globalThis.postMessage(response, { transfer: [] });
  }
});
