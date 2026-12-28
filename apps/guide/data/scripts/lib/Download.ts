import {
  Array,
  Data,
  DateTime,
  Effect,
  FileSystem,
  pipe,
  Record,
  Schema,
} from "effect";
import type { PlatformError } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import type { HttpClientError } from "effect/http";

import {
  BionessFile,
  CACHE_DIR,
  DATA_DIR,
  Lock,
  SteamFile,
  TokensFile,
  WikiFile,
} from "./Cache.ts";
import { unzipText } from "./Zip.ts";

const AGENT = "Mozilla/5.0 (compatible; catalog-fetch/1.0)";
const WIKI_API = "https://vampire.survivors.wiki/api.php";
const STEAM = "https://steamcommunity.com/achievements/1794680/?l=english";
const BIONESS =
  "https://docs.google.com/spreadsheets/d/1GBF7kuzq9PDLiHbXDSHfSLM6xqDqqMYYjBCsRCZcF-A/export?format=xlsx";
const TOKENS = [
  "https://danmer.github.io/vs-build-planner/data.js",
  "https://mozzarellathicc.github.io/vs-build-planner/data.js",
];
/** Written by hand: the sheet shows it as text in its cover page. */
const BIONESS_UPDATED_AT = "2025-07-01";
const PAGES = [
  "Achievements",
  "Collection",
  "Secrets",
  // Routes cite these, and no category below lists them.
  "Banish",
  "Big Fuzz",
  "Revival",
  "Template:FireWeaponsList",
  "The Reaper",
  "The Trickster",
];
const CATEGORIES = [
  "Weapons",
  "Passive items",
  "Pickups",
  "Relics",
  "Stages",
  "Characters",
  "Arcanas",
  "Darkanas",
];

/** No complete answer: there is no connection, or it dropped halfway. */
export class SourceUnreachable extends Data.TaggedError("SourceUnreachable")<{
  readonly cause: HttpClientError.HttpClientError;
  readonly url: string;
}> {}

/** The source answered with a status that is not a success. */
export class SourceRejected extends Data.TaggedError("SourceRejected")<{
  readonly status: number;
  readonly url: string;
}> {}

export class FileFailed extends Data.TaggedError("FileFailed")<{
  readonly cause: PlatformError.PlatformError;
  readonly path: string;
}> {}

type DownloadFailed = SourceRejected | SourceUnreachable;

const download = Effect.fnUntraced(function* (
  request: HttpClientRequest.HttpClientRequest
) {
  const client = yield* HttpClient.HttpClient;
  const bytes = yield* pipe(
    request,
    HttpClientRequest.setHeader("User-Agent", AGENT),
    client.execute,
    Effect.flatMap(HttpClientResponse.filterStatusOk),
    Effect.flatMap((response) => response.arrayBuffer),
    Effect.mapError((cause) =>
      cause.reason._tag === "StatusCodeError"
        ? new SourceRejected({
            status: cause.reason.response.status,
            url: request.url,
          })
        : new SourceUnreachable({ cause, url: request.url })
    )
  );

  return Buffer.from(bytes);
});

const save = Effect.fnUntraced(function* <T, E>(
  path: string,
  schema: Schema.Codec<T, E>,
  value: T
) {
  const files = yield* FileSystem.FileSystem;
  const text = yield* Schema.encodeEffect(Schema.fromJsonString(schema))(value);
  yield* pipe(
    files.writeFileString(path, `${text}\n`),
    Effect.mapError((cause) => new FileFailed({ cause, path }))
  );
});

const Continue = Schema.optionalKey(
  Schema.Struct({ cmcontinue: Schema.String })
);
const Members = Schema.Struct({
  continue: Continue,
  query: Schema.Struct({
    categorymembers: Schema.Array(Schema.Struct({ title: Schema.String })),
  }),
});
const Revisions = Schema.Struct({
  query: Schema.Struct({
    pages: Schema.Array(
      Schema.Struct({
        revisions: Schema.optionalKey(
          Schema.Array(
            Schema.Struct({
              revid: Schema.Int,
              slots: Schema.Struct({
                main: Schema.Struct({ content: Schema.String }),
              }),
              timestamp: Schema.String,
            })
          )
        ),
        title: Schema.String,
      })
    ),
  }),
});

const wiki = <T, E>(
  schema: Schema.Codec<T, E>,
  parameters: Record<string, string>
) =>
  pipe(
    HttpClientRequest.post(WIKI_API),
    HttpClientRequest.bodyUrlParams({
      action: "query",
      format: "json",
      formatversion: "2",
      ...parameters,
    }),
    download,
    Effect.flatMap((body) =>
      Schema.decodeEffect(Schema.fromJsonString(schema))(body.toString("utf-8"))
    )
  );

const members = (
  category: string,
  from?: string
): Effect.Effect<
  readonly string[],
  DownloadFailed | Schema.SchemaError,
  HttpClient.HttpClient
> =>
  Effect.gen(function* () {
    const page = yield* wiki(Members, {
      cmlimit: "max",
      cmnamespace: "0",
      cmtitle: `Category:${category}`,
      list: "categorymembers",
      ...(from !== undefined && { cmcontinue: from }),
    });
    const titles = Array.map(page.query.categorymembers, ({ title }) => title);
    const next = page.continue?.cmcontinue;
    if (next === undefined) {
      return titles;
    }
    const rest = yield* members(category, next);

    return Array.appendAll(titles, rest);
  });

const pagesBy = (key: "revids" | "titles", values: readonly string[]) =>
  pipe(
    Array.chunksOf(values, 50),
    Effect.forEach((chunk) =>
      pipe(
        wiki(Revisions, {
          [key]: Array.join(chunk, "|"),
          prop: "revisions",
          rvprop: "content|timestamp|ids",
          rvslots: "main",
          ...(key === "titles" && { redirects: "1" }),
        }),
        Effect.delay("300 millis")
      )
    ),
    Effect.map((answers) =>
      pipe(
        Array.flatMap(answers, ({ query }) => query.pages),
        Array.flatMap(({ revisions = [], title }) =>
          Array.map(
            revisions,
            ({ revid, slots, timestamp }) =>
              [
                title,
                { revision: revid, text: slots.main.content, timestamp },
              ] as const
          )
        ),
        Record.fromEntries
      )
    )
  );

const latestPages = Effect.gen(function* () {
  const listed = yield* Effect.forEach(CATEGORIES, (name) => members(name));
  const titles = Array.dedupe([...PAGES, ...Array.flatten(listed)]);
  return yield* pagesBy("titles", titles);
});

const LOCK_PATH = `${DATA_DIR}sources.lock.json`;

const readLock = Effect.gen(function* () {
  const files = yield* FileSystem.FileSystem;
  const text = yield* pipe(
    files.readFileString(LOCK_PATH),
    Effect.mapError((cause) => new FileFailed({ cause, path: LOCK_PATH }))
  );

  return yield* Schema.decodeEffect(Schema.fromJsonString(Lock))(text);
});

/** The page embeds its data as JSON inside a JSON string, twice escaped. */
const steamGroups = (html: string) => {
  const flat = html
    .replaceAll(String.raw`\\\"`, "\u0001")
    .replaceAll(String.raw`\"`, '"');
  const start = flat.indexOf('"groups":[');
  const end = flat.indexOf("}]}]", start);
  return flat
    .slice(start + '"groups":'.length, end + 4)
    .replaceAll("\u0001", String.raw`\"`)
    .replaceAll(String.raw`\\`, "\\");
};

const steam = pipe(
  download(HttpClientRequest.get(STEAM)),
  Effect.flatMap((body) =>
    Schema.decodeEffect(Schema.fromJsonString(SteamFile))(
      steamGroups(body.toString("utf-8"))
    )
  )
);

const unescapeXml = (text: string) =>
  text
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");

const attribute = (tag: string, name: string) =>
  new RegExp(`(?:^|\\s)${name}="(?<value>[^"]*)"`, "u").exec(tag)?.groups
    ?.value ?? "";

const texts = (xml: string) =>
  pipe(
    [...xml.matchAll(/<t(?:\s[^>]*)?>(?<text>[^<]*)<\/t>/gu)],
    Array.map(([, text = ""]) => unescapeXml(text)),
    Array.join("")
  );

const bioness = (archive: Buffer): BionessFile => {
  const files = unzipText(archive);
  const file = (name: string) => files.get(name) ?? "";
  const shared = Array.map(
    [...file("xl/sharedStrings.xml").matchAll(/<si>(?<xml>.*?)<\/si>/gsu)],
    ([, xml = ""]) => texts(xml)
  );
  const sheets = [
    ...file("xl/workbook.xml").matchAll(/<sheet\s(?<tag>[^>]*)\/>/gu),
  ];
  return pipe(
    sheets,
    Array.map(([, tag = ""], index) => {
      const xml = file(`xl/worksheets/sheet${index + 1}.xml`);
      const relations = new Map(
        Array.map(
          [
            ...file(`xl/worksheets/_rels/sheet${index + 1}.xml.rels`).matchAll(
              /<Relationship\s(?<tag>[^>]*)\/>/gu
            ),
          ],
          ([, relation = ""]) =>
            [
              attribute(relation, "Id"),
              unescapeXml(attribute(relation, "Target")),
            ] as const
        )
      );
      const links = new Map(
        Array.map(
          [...xml.matchAll(/<hyperlink\s(?<tag>[^>]*)\/>/gu)],
          ([, link = ""]) => {
            const place = unescapeXml(attribute(link, "location"));
            const target = relations.get(attribute(link, "r:id")) ?? "";
            return [
              attribute(link, "ref"),
              place === "" ? target : `${target}#${place}`,
            ] as const;
          }
        )
      );
      const cells = pipe(
        [...xml.matchAll(/<c\s(?<tag>[^>]*?)(?:\/>|>(?<inner>.*?)<\/c>)/gsu)],
        Array.map(([, cell = "", inner = ""]) => {
          const reference = attribute(cell, "r");
          const raw =
            /<v>(?<value>[^<]*)<\/v>/u.exec(inner)?.groups?.value ?? "";
          const value =
            attribute(cell, "t") === "s"
              ? (shared[Number(raw)] ?? "")
              : unescapeXml(raw) || texts(inner);
          const link = links.get(reference);
          return [
            reference,
            { text: value, ...(link !== undefined && { link }) },
          ] as const;
        }),
        Array.filter(([, { text }]) => text !== "")
      );
      return [
        unescapeXml(attribute(tag, "name")),
        Record.fromEntries(cells),
      ] as const;
    }),
    Record.fromEntries
  );
};

/** `"id": "x", "name": "Y"` pairs. The file is JavaScript, so it is not run. */
const tokens = (script: string) =>
  Array.map(
    [
      ...script.matchAll(
        /"?id"?:\s*"(?<id>[^"]+)",\s*"?name"?:\s*"(?<name>(?:[^"\\]|\\.)*)"/gu
      ),
    ],
    ([, id = "", name = ""]) =>
      [id, name.replaceAll(/\\(?<char>.)/gu, "$<char>")] as const
  );

/** Downloads every source into `data/.cache`. An update also rewrites the lock. */
export const downloadSources = Effect.fn("Download.downloadSources")(
  function* ({ isUpdate }: { readonly isUpdate: boolean }) {
    const files = yield* FileSystem.FileSystem;
    yield* pipe(
      files.makeDirectory(CACHE_DIR, { recursive: true }),
      Effect.mapError((cause) => new FileFailed({ cause, path: CACHE_DIR }))
    );
    const wantedPages = isUpdate
      ? latestPages
      : pipe(
          readLock,
          Effect.flatMap((lock) =>
            pagesBy(
              "revids",
              pipe(
                Record.values(lock.wiki),
                Array.map(({ revision }) => String(revision))
              )
            )
          )
        );

    // Each source is a different server, so they are asked at the same time.
    const [pages, english, sheet, scripts] = yield* Effect.all(
      [
        wantedPages,
        steam,
        download(HttpClientRequest.get(BIONESS)),
        Effect.forEach(TOKENS, (url) => download(HttpClientRequest.get(url))),
      ],
      { concurrency: "unbounded" }
    );
    const names = pipe(
      scripts,
      Array.flatMap((body) => tokens(body.toString("utf-8"))),
      Record.fromEntries
    );
    yield* save(`${CACHE_DIR}wiki.json`, WikiFile, pages);
    yield* save(`${CACHE_DIR}steam.en.json`, SteamFile, english);
    yield* save(`${CACHE_DIR}bioness.json`, BionessFile, bioness(sheet));
    yield* save(`${CACHE_DIR}tokens.json`, TokensFile, names);

    if (isUpdate) {
      const now = yield* DateTime.now;
      const lock: Lock = {
        bionessUpdatedAt: BIONESS_UPDATED_AT,
        retrievedAt: DateTime.formatIsoDateUtc(now),
        wiki: Record.map(pages, ({ revision, timestamp }) => ({
          revision,
          timestamp,
        })),
      };
      yield* save(LOCK_PATH, Lock, lock);
    }
    yield* Effect.log(
      `wiki ${Record.size(pages)} · steam ${english.length} grupos · bioness ${Record.size(bioness(sheet))} hojas · tokens ${Record.size(names)}`
    );
  }
);
