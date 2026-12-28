/**
 * Downloads every source into `data/.cache`.
 *
 *   node data/scripts/fetch.ts            uses the wiki revisions in sources.lock.json
 *   node data/scripts/fetch.ts --update   takes the latest ones and rewrites the lock
 */
import { NodeFileSystem, NodeRuntime } from "@effect/platform-node";
import { Effect, Layer } from "effect";
import { FetchHttpClient, HttpClient } from "effect/http";

import { downloadSources } from "./lib/Download.ts";

const services = Layer.mergeAll(
  FetchHttpClient.layer,
  NodeFileSystem.layer,
  // These sites are not ours: they get no tracing headers.
  Layer.succeed(HttpClient.TracerPropagationEnabled, false)
);

NodeRuntime.runMain(
  Effect.provide(
    downloadSources({ isUpdate: process.argv.includes("--update") }),
    services
  )
);
