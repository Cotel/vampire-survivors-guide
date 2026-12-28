import { Effect, Schedule, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import type { HttpClientError } from "effect/http";
import { Atom } from "effect/reactivity";

import { Catalog } from "#catalog";
import { patiently, runtime } from "#ui/lib/client.ts";

/** Its own file, so a change in the code does not download it again. */
const address = new URL("../../../data/catalog.json", import.meta.url).href;

/** The answer arrived, and the connection dropped before its body ended. */
const isCutShort = ({ reason }: HttpClientError.HttpClientError) =>
  reason._tag === "DecodeError";

const readCatalog = Effect.fnUntraced(function* (get: Atom.AtomContext) {
  const client = yield* HttpClient.HttpClient;
  // `patiently` already waits for a server that does not answer.
  const text = yield* patiently(get)(client)
    .get(address)
    .pipe(
      Effect.flatMap(HttpClientResponse.filterStatusOk),
      Effect.flatMap((response) => response.text),
      Effect.retry({
        schedule: Schedule.exponential("300 millis"),
        times: 3,
        while: isCutShort,
      })
    );

  return yield* Schema.decodeEffect(Schema.fromJsonString(Catalog.Catalog))(
    text
  );
});

/** After a failure, refresh it to download it again. */
export const catalogAtom = Atom.keepAlive(runtime.atom(readCatalog));
