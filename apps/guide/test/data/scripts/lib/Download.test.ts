import { assert, describe, it } from "@effect/vitest";
import {
  Array,
  Effect,
  Fiber,
  FileSystem,
  Layer,
  PlatformError,
  Record,
  Ref,
  Schema,
} from "effect";
import { HttpClient, HttpClientError, HttpClientResponse } from "effect/http";
import type { HttpClientRequest } from "effect/http";
import { TestClock } from "effect/testing";

import {
  CACHE_DIR,
  DATA_DIR,
  Lock,
} from "../../../../data/scripts/lib/Cache.ts";
import { downloadSources } from "../../../../data/scripts/lib/Download.ts";

const LOCK_PATH = `${DATA_DIR}sources.lock.json`;

/** A compressed workbook: one sheet, `Uno & dos`, with `Látigo ñ €` in A1. */
const WORKBOOK =
  "UEsDBBQAAAAIAFxgnF3qOPWhKAAAACkAAAAPAAAAeGwvd29ya2Jvb2sueG1ssynOSE0tUchLzE21VQrNy1dQS8wtsFZIyS9WUgBLeabYKhkq6dsBAFBLAwQUAAAACABcYJxdLvIhyB8AAAAeAAAAFAAAAHhsL3NoYXJlZFN0cmluZ3MueG1ssynOtLMpsfM5vLAkMz1f4fBGhUdNa2z0S+xs9IEyAFBLAwQUAAAACABcYJxd8XrvtR4AAAAcAAAAGAAAAHhsL3dvcmtzaGVldHMvc2hlZXQxLnhtbLNJViiyVXI0VFIosVUqVrKzKbMzsNEvs7PRT7YDAFBLAQIUAxQAAAAIAFxgnF3qOPWhKAAAACkAAAAPAAAAAAAAAAAAAACAAQAAAAB4bC93b3JrYm9vay54bWxQSwECFAMUAAAACABcYJxdLvIhyB8AAAAeAAAAFAAAAAAAAAAAAAAAgAFVAAAAeGwvc2hhcmVkU3RyaW5ncy54bWxQSwECFAMUAAAACABcYJxd8XrvtR4AAAAcAAAAGAAAAAAAAAAAAAAAgAGmAAAAeGwvd29ya3NoZWV0cy9zaGVldDEueG1sUEsFBgAAAAADAAMAxQAAAPoAAAAAAA==";

const steamPage = String.raw`<script>\"groups\":[{\"dlcappid\":1,\"id\":2,\"name\":\"Base\",\"achievements\":[{\"api_name\":\"a\",\"description\":\"Say \\\"hi\\\"\",\"name\":\"Hi\"}]}]</script>`;

const formOf = ({ body }: HttpClientRequest.HttpClientRequest) =>
  body._tag === "Uint8Array" ? new TextDecoder().decode(body.body) : "";

/** One page for every question, and `Weapons` in two parts. */
const wikiAnswer = (form: URLSearchParams) => {
  const isFirstPart =
    form.get("cmtitle") === "Category:Weapons" && !form.has("cmcontinue");

  return Response.json({
    ...(isFirstPart && { continue: { cmcontinue: "page|2" } }),
    query: {
      categorymembers: [{ title: isFirstPart ? "Whip" : "Bloody Tear" }],
      pages: [
        { title: "Missing" },
        {
          revisions: [
            {
              revid: 7,
              slots: { main: { content: "Látigo €\r\n" } },
              timestamp: "2026-12-22T04:03:42Z",
            },
          ],
          title: "Whip",
        },
      ],
    },
  });
};

const everySource = (request: HttpClientRequest.HttpClientRequest) => {
  if (request.url.startsWith("https://vampire.survivors.wiki/")) {
    return wikiAnswer(new URLSearchParams(formOf(request)));
  }
  if (request.url.startsWith("https://steamcommunity.com/")) {
    return new Response(steamPage);
  }
  if (request.url.startsWith("https://docs.google.com/")) {
    return new Response(Buffer.from(WORKBOOK, "base64"));
  }

  return new Response(String.raw`{ "id": "WHIP", "name": "The \"Whip\"" }`);
};

const encodedLock = Schema.encodeSync(Schema.fromJsonString(Lock))({
  bionessUpdatedAt: "2025-07-01",
  retrievedAt: "2026-12-26",
  wiki: {
    Axe: { revision: 12, timestamp: "2026-12-15T23:44:28Z" },
    Whip: { revision: 7, timestamp: "2026-12-22T04:03:42Z" },
  },
});

const notFound = PlatformError.systemError({
  _tag: "NotFound",
  method: "open",
  module: "FileSystem",
});

/** The outside world: what the sources answer and what the disk accepts. */
const makeOutside = ({
  answer = everySource,
  files = {},
}: {
  readonly answer?: (
    request: HttpClientRequest.HttpClientRequest
  ) => Response | HttpClientError.HttpClientError;
  readonly files?: Partial<FileSystem.FileSystem>;
} = {}) =>
  Effect.gen(function* () {
    const requests = yield* Ref.make<
      readonly HttpClientRequest.HttpClientRequest[]
    >([]);
    const written = yield* Ref.make<Record<string, string>>({});
    const client = HttpClient.make((request) =>
      Effect.gen(function* () {
        yield* Ref.update(requests, Array.append(request));
        const answered = answer(request);

        return answered instanceof Response
          ? HttpClientResponse.fromWeb(request, answered)
          : yield* answered;
      })
    );
    const layer = Layer.mergeAll(
      Layer.succeed(HttpClient.HttpClient, client),
      FileSystem.layerNoop({
        makeDirectory: () => Effect.void,
        readFileString: () => Effect.succeed(encodedLock),
        writeFileString: (path, text) =>
          Ref.update(written, Record.set(path, text)),
        ...files,
      })
    );

    return {
      /** Runs the download to its end, without waiting between wiki pages. */
      download: Effect.fnUntraced(function* (options: {
        readonly isUpdate: boolean;
      }) {
        const running = yield* Effect.forkChild(
          downloadSources(options).pipe(Effect.provide(layer))
        );
        yield* TestClock.adjust("1 minute");

        return yield* Fiber.join(running);
      }),
      requests: Ref.get(requests),
      written: Ref.get(written),
    };
  });

const cacheFiles = {
  [`${CACHE_DIR}bioness.json`]: '{"Uno & dos":{"A1":{"text":"Látigo ñ €"}}}\n',
  [`${CACHE_DIR}steam.en.json`]:
    '[{"achievements":[{"api_name":"a","description":"Say \\"hi\\"","name":"Hi"}],"dlcappid":1,"id":2,"name":"Base"}]\n',
  [`${CACHE_DIR}tokens.json`]: '{"WHIP":"The \\"Whip\\""}\n',
  [`${CACHE_DIR}wiki.json`]:
    '{"Whip":{"revision":7,"text":"Látigo €\\r\\n","timestamp":"2026-12-22T04:03:42Z"}}\n',
};

const steamIs =
  (
    answer: (
      request: HttpClientRequest.HttpClientRequest
    ) => Response | HttpClientError.HttpClientError
  ) =>
  (request: HttpClientRequest.HttpClientRequest) =>
    request.url.startsWith("https://steamcommunity.com/")
      ? answer(request)
      : everySource(request);

describe("descarga de las fuentes", () => {
  it.effect("pide a la wiki las revisiones fijadas y no toca el fijado", () =>
    Effect.gen(function* () {
      const outside = yield* makeOutside();
      yield* outside.download({ isUpdate: false });
      const requests = yield* outside.requests;
      const forms = Array.filter(
        Array.map(requests, formOf),
        (form) => form !== ""
      );

      assert.deepStrictEqual(forms, [
        "action=query&format=json&formatversion=2&revids=12%7C7&prop=revisions&rvprop=content%7Ctimestamp%7Cids&rvslots=main",
      ]);
      const written = yield* outside.written;
      assert.deepStrictEqual(written, cacheFiles);
    })
  );

  it.effect("se identifica igual ante todas las fuentes", () =>
    Effect.gen(function* () {
      const outside = yield* makeOutside();
      yield* outside.download({ isUpdate: false });
      const requests = yield* outside.requests;

      assert.sameMembers(
        Array.map(
          requests,
          ({ method, url }) => `${method} ${new URL(url).host}`
        ),
        [
          "POST vampire.survivors.wiki",
          "GET steamcommunity.com",
          "GET docs.google.com",
          "GET danmer.github.io",
          "GET mozzarellathicc.github.io",
        ]
      );
      assert.deepStrictEqual(
        Array.dedupe(
          Array.map(requests, ({ headers }) => headers["user-agent"])
        ),
        ["Mozilla/5.0 (compatible; catalog-fetch/1.0)"]
      );
    })
  );

  it.effect(
    "al actualizar recorre las categorías enteras y fija lo que llega",
    () =>
      Effect.gen(function* () {
        const outside = yield* makeOutside();
        yield* outside.download({ isUpdate: true });
        const requests = yield* outside.requests;
        const forms = Array.map(
          requests,
          (request) => new URLSearchParams(formOf(request))
        );
        const weapons = Array.filter(
          forms,
          (form) => form.get("cmtitle") === "Category:Weapons"
        );
        const pages = Array.filter(forms, (form) => form.has("titles"));

        assert.deepStrictEqual(
          Array.map(weapons, (form) => form.get("cmcontinue")),
          [null, "page|2"]
        );
        assert.deepStrictEqual(
          Array.map(pages, (form) => [
            form.get("titles"),
            form.get("redirects"),
          ]),
          [
            [
              "Achievements|Collection|Secrets|Banish|Big Fuzz|Revival|Template:FireWeaponsList|The Reaper|The Trickster|Whip|Bloody Tear",
              "1",
            ],
          ]
        );
        const written = yield* outside.written;
        assert.deepStrictEqual(written, {
          ...cacheFiles,
          [LOCK_PATH]:
            '{"bionessUpdatedAt":"2025-07-01","retrievedAt":"1970-01-01","wiki":{"Whip":{"revision":7,"timestamp":"2026-12-22T04:03:42Z"}}}\n',
        });
      })
  );

  it.effect("dice qué fuente rechaza la petición y no escribe nada", () =>
    Effect.gen(function* () {
      const outside = yield* makeOutside({
        answer: steamIs(() => new Response("", { status: 503 })),
      });
      const failure = yield* Effect.flip(outside.download({ isUpdate: true }));

      assert(failure._tag === "SourceRejected");
      assert.strictEqual(failure.status, 503);
      assert.include(failure.url, "steamcommunity.com");
      const written = yield* outside.written;
      assert.deepStrictEqual(written, {});
    })
  );

  it.effect.each([
    [
      "no hay conexión",
      (request: HttpClientRequest.HttpClientRequest) =>
        new HttpClientError.HttpClientError({
          reason: new HttpClientError.TransportError({ request }),
        }),
    ],
    [
      "la respuesta llega cortada",
      () =>
        new Response(
          new ReadableStream({
            start: (controller) => {
              controller.error(new TypeError("terminated"));
            },
          })
        ),
    ],
  ] as const)("dice qué fuente no responde si %s", ([, answer]) =>
    Effect.gen(function* () {
      const outside = yield* makeOutside({ answer: steamIs(answer) });
      const failure = yield* Effect.flip(outside.download({ isUpdate: false }));

      assert(failure._tag === "SourceUnreachable");
      assert.include(failure.url, "steamcommunity.com");
      const written = yield* outside.written;
      assert.deepStrictEqual(written, {});
    })
  );

  it.effect.each([
    [
      "crear la carpeta",
      { makeDirectory: () => Effect.fail(notFound) },
      CACHE_DIR,
    ],
    [
      "leer el fijado",
      { readFileString: () => Effect.fail(notFound) },
      LOCK_PATH,
    ],
    [
      "guardar una descarga",
      { writeFileString: () => Effect.fail(notFound) },
      `${CACHE_DIR}wiki.json`,
    ],
  ] as const)("dice qué fichero falla al %s", ([, files, path]) =>
    Effect.gen(function* () {
      const outside = yield* makeOutside({ files });
      const failure = yield* Effect.flip(outside.download({ isUpdate: false }));

      assert(failure._tag === "FileFailed");
      assert.strictEqual(failure.path, path);
      assert.strictEqual(failure.cause, notFound);
    })
  );
});
