import { readFile, writeFile } from "node:fs/promises";

import { Array, Option, pipe, Schema } from "effect";

import { Catalog } from "#contracts";

import { COUNTS } from "../curated/counts.ts";
import { ALIASES } from "../curated/entities.ts";
import { GAPS } from "../curated/gaps.ts";
import { BIONESS_SOURCE, buildsOf, ratingsOf } from "./lib/Bioness.ts";
import {
  BionessFile,
  CACHE_DIR,
  DATA_DIR,
  Lock,
  SteamFile,
  TokensFile,
  WikiFile,
} from "./lib/Cache.ts";
import { entitiesOf, lookupIn, readPages } from "./lib/Entities.ts";
import { loose } from "./lib/Names.ts";
import { listAchievements, objectivesOf } from "./lib/Objectives.ts";
import { recipesOf } from "./lib/Recipes.ts";
import { officialName, rewardsIn } from "./lib/Rewards.ts";

/** Builds `data/catalog.json` from the pinned downloads and curated files. */

const GAME_VERSION = "1.17";

const PACKS: readonly Catalog.Pack[] = [
  { id: "base", name: "Vampire Survivors", steamAppId: 1_794_680 },
  { id: "moonspell", name: "Legacy of the Moonspell", steamAppId: 2_230_760 },
  { id: "foscari", name: "Tides of the Foscari", steamAppId: 2_313_550 },
  { id: "emergency-meeting", name: "Emergency Meeting", steamAppId: 2_690_330 },
  { id: "operation-guns", name: "Operation Guns", steamAppId: 2_887_680 },
  { id: "castlevania", name: "Ode to Castlevania", steamAppId: 3_210_350 },
  { id: "emerald-diorama", name: "Emerald Diorama", steamAppId: 3_451_100 },
  { id: "ante-chamber", name: "Ante Chamber", steamAppId: 3_929_770 },
  { id: "bloodmoon", name: "Legacy of the Bloodmoon", steamAppId: 4_781_330 },
];

/** Steam still shows the old name of this achievement in Spanish. */
const STALE_NAMES: ReadonlySet<string> = new Set(["Spiritoso"]);

const read = async <
  S extends Schema.Top & { readonly DecodingServices: never },
>(
  schema: S,
  path: string
): Promise<S["Type"]> =>
  Schema.decodeUnknownSync(schema)(JSON.parse(await readFile(path, "utf-8")));

const [wiki, english, spanish, bioness, tokens, lock] = await Promise.all([
  read(WikiFile, `${CACHE_DIR}wiki.json`),
  read(SteamFile, `${CACHE_DIR}steam.en.json`),
  read(SteamFile, `${CACHE_DIR}steam.es.json`),
  read(BionessFile, `${CACHE_DIR}bioness.json`),
  read(TokensFile, `${CACHE_DIR}tokens.json`),
  read(Lock, `${DATA_DIR}sources.lock.json`),
]);

const achievements = listAchievements(english, spanish);

/** Official names: an achievement called like the thing, or like its hyper. */
const spanishNames = new Map(
  pipe(
    achievements,
    Array.filter(({ name }) => !STALE_NAMES.has(name)),
    Array.flatMap(({ es, name }) => {
      const from = officialName(name);
      const to = officialName(es.name).replace(/^(?<n>[XVI\d]+) - /u, "$<n>: ");
      const isHyper = from.startsWith("Hyper ");
      return isHyper
        ? ([[loose(from.slice(6)), to.replace(/ difícil$/u, "")]] as const)
        : ([[loose(from.replace(/^[XVI\d]+ - /u, "")), to]] as const);
    })
  )
);

const pages = readPages(wiki);
const entities = pipe(
  entitiesOf(pages),
  Array.map((entity) => {
    const nameEs = spanishNames.get(loose(entity.name));
    return nameEs === undefined || nameEs === entity.name
      ? entity
      : { ...entity, nameEs };
  })
);
const lookup = lookupIn(entities, ALIASES);

const [firstCollection = ""] = (wiki.Collection?.text ?? "").split("==EXTRA==");
const version10 = new Set(
  pipe(
    entities,
    Array.filter(({ name }) => firstCollection.includes(`|${name}}}`)),
    Array.map(({ id }) => id)
  )
);
const recipes = recipesOf(pages, version10, lookup);

const words = { entities, lookup, recipes };
const objectives = objectivesOf(
  achievements,
  rewardsIn(wiki, lookup),
  wiki,
  words
);

const builds = buildsOf(bioness, tokens, lookup);
const { ratings, unknown } = ratingsOf(bioness, lookup);

const { bionessUpdatedAt, retrievedAt } = lock;
const cited = new Set(
  pipe(
    [...entities, ...recipes, ...objectives],
    Array.flatMap(({ sources }) => sources)
  )
);
const sources: readonly Catalog.Source[] = [
  {
    id: "steam:achievements",
    retrievedAt,
    title: "Logros de Vampire Survivors en Steam",
    url: "https://steamcommunity.com/stats/1794680/achievements/?l=spanish",
  },
  {
    id: BIONESS_SOURCE,
    retrievedAt,
    title: "Vampire Survivors Comprehensive Tier List, de Bioness",
    updatedAt: bionessUpdatedAt,
    url: "https://docs.google.com/spreadsheets/d/1GBF7kuzq9PDLiHbXDSHfSLM6xqDqqMYYjBCsRCZcF-A",
  },
  ...pipe(
    Object.entries(lock.wiki),
    Array.filter(([title]) => cited.has(`wiki:${title}`)),
    Array.map(([title, { revision, timestamp }]) => ({
      id: `wiki:${title}`,
      retrievedAt,
      revision,
      title,
      updatedAt: timestamp,
      url: `https://vampire.survivors.wiki/index.php?title=${encodeURIComponent(title.replaceAll(" ", "_"))}&oldid=${revision}`,
    }))
  ),
];

const recognised: readonly Catalog.Binding[] = pipe(
  objectives,
  Array.flatMap(
    ({ facets, id, menu, steamApiName }): readonly Catalog.Binding[] => {
      if (steamApiName !== undefined) {
        return [{ entryId: id, steam: steamApiName }];
      }
      if (facets.includes("secret")) {
        return [
          {
            entryId: id,
            save: { id: id.slice("secret:".length), list: "Secrets" },
          },
        ];
      }
      const gameId = pipe(
        entities,
        Array.findFirst((entity) => entity.id === menu?.target),
        Option.getOrUndefined
      )?.gameId;
      return gameId === undefined
        ? []
        : [{ entryId: id, save: { id: gameId, list: "BoughtCharacters" } }];
    }
  )
);

const bindings = pipe(
  recognised,
  Array.map((binding): Catalog.Binding => {
    const counts = COUNTS[binding.entryId];
    return counts === undefined ? binding : { ...binding, counts };
  })
);

const catalog = Schema.decodeSync(Catalog.Catalog)({
  bindings,
  builds,
  catalogVersion: `${GAME_VERSION}+${retrievedAt}`,
  entities,
  gameVersion: GAME_VERSION,
  gaps: GAPS,
  objectives,
  packs: PACKS,
  platform: "steam",
  ratings,
  recipes,
  schemaVersion: Catalog.SCHEMA_VERSION,
  sources,
});

await writeFile(
  `${DATA_DIR}catalog.json`,
  `${JSON.stringify(catalog, undefined, 1)}\n`
);

const count = (status: Catalog.Verification["status"]) =>
  pipe(
    objectives,
    Array.filter(({ verification }) => verification.status === status)
  ).length;
console.log(
  `${objectives.length} objetivos: ${count("verified")} verificados, ${count("partial")} parciales, ${count("unverified")} sin ruta`
);
console.log(
  `${builds.length} builds y ${ratings.length} valoraciones. Sin entidad: ${pipe(unknown, Array.join(", "))}`
);
