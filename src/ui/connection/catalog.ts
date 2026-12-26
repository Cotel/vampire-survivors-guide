import { Effect, Schedule } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { Atom } from "effect/reactivity";

import { Catalog } from "#contracts";

import { runtime } from "./client.ts";

/** Its own file, so a change in the code does not download it again. */
const address = new URL("../../../data/catalog.json", import.meta.url).href;

const readCatalog = Effect.gen(function* () {
  const client = yield* HttpClient.HttpClient;
  const response = yield* client.get(address);

  return yield* HttpClientResponse.filterStatusOk(response).pipe(
    Effect.flatMap(HttpClientResponse.schemaBodyJson(Catalog.Catalog))
  );
}).pipe(
  Effect.retry({ schedule: Schedule.exponential("300 millis"), times: 3 })
);

/** After a failure, refresh it to download it again. */
export const catalogAtom = Atom.keepAlive(runtime.atom(readCatalog));
