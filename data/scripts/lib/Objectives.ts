import { Array, Option, pipe } from "effect";

import type { Catalog } from "#contracts";

import { ACHIEVEMENTS, EXTRA_NEEDS } from "../../curated/achievements.ts";
import { ALSO_PACKS, COLLECTION } from "../../curated/collection.ts";
import { SECRET_UNLOCKS, SECRETS } from "../../curated/secrets.ts";
import type { SteamAchievement, SteamFile, WikiFile } from "./Cache.ts";
import { readCondition } from "./Conditions.ts";
import type { Vocabulary } from "./Conditions.ts";
import type { Draft } from "./Draft.ts";
import { any, done } from "./Draft.ts";
import { slug } from "./Names.ts";
import { resolver } from "./Resolve.ts";
import type { Route } from "./Resolve.ts";
import type { Reward } from "./Rewards.ts";
import { officialName } from "./Rewards.ts";
import { plain, tables } from "./Wiki.ts";

const PENDING = "Ruta pendiente de documentar.";

/** App of each Steam group, to know which pack an achievement belongs to. */
const PACK_OF_GROUP: Readonly<Record<number, Catalog.PackId>> = {
  0: "base",
  1: "moonspell",
  2: "foscari",
  3: "base",
  4: "emergency-meeting",
  5: "operation-guns",
  6: "castlevania",
  7: "emerald-diorama",
  8: "ante-chamber",
  9: "bloodmoon",
};

export interface Listed extends SteamAchievement {
  readonly es: SteamAchievement;
  readonly order: number;
  readonly pack: Catalog.PackId;
}

const pagesOf = ({ pages = [] }: Draft) =>
  pipe(
    pages,
    Array.map((page) => `wiki:${page}`)
  );

export const listAchievements = (
  english: typeof SteamFile.Type,
  spanish: typeof SteamFile.Type
): readonly Listed[] => {
  const translated = new Map(
    pipe(
      spanish,
      Array.flatMap(({ achievements }) => achievements),
      Array.map((achievement) => [achievement.api_name, achievement])
    )
  );
  return pipe(
    english,
    Array.flatMap(({ achievements, id }) =>
      pipe(
        achievements,
        Array.map((achievement) => ({
          ...achievement,
          es: translated.get(achievement.api_name) ?? achievement,
          pack: PACK_OF_GROUP[id] ?? "base",
        }))
      )
    ),
    Array.map((achievement, order) => ({ ...achievement, order }))
  );
};

/** Entries of the Collection, in the order of the game. */
export const collectionOf = (
  wiki: WikiFile,
  { lookup }: Vocabulary
): readonly Catalog.EntityId[] =>
  pipe(
    [
      ...(wiki.Collection?.text ?? "").matchAll(
        /\{\{CollectionTableCell\|(?<cell>[^{}]+)\}\}/gu
      ),
    ],
    Array.map(({ groups }) => {
      const [name = "", page = "", label = ""] = pipe(
        (groups?.cell ?? "").split("|"),
        Array.map((part) => part.trim())
      );
      const id = pipe(
        [label, name, page],
        Array.map((text) =>
          text === ""
            ? undefined
            : lookup(text.replace(/ \([^)]*\)$/u, ""), [
                "weapon",
                "passive",
                "arcana",
                "darkana",
                "relic",
                "pickup",
              ])
        ),
        Array.findFirst((found) => found !== undefined),
        Option.getOrUndefined
      );
      if (id === undefined) {
        throw new Error(`Colección: no existe ${name} | ${page} | ${label}`);
      }
      return id;
    })
  );

const NOT_IN_FIRST_SET: ReadonlySet<Catalog.EntityId> = new Set([
  "weapon:ashes-of-muspell",
  "weapon:flames-of-misspell",
  "weapon:sole-solution",
  "weapon:super-candybox-ii-turbo",
  "weapon:victory-sword",
]);

/** Entries of version 1.0 that count towards Queen Sigma. */
const firstVersion = (
  wiki: WikiFile,
  words: Vocabulary
): readonly Catalog.EntityId[] => {
  const page = wiki.Collection;
  const [first = ""] = (page?.text ?? "").split("\n==EXTRA==");
  return pipe(
    page === undefined
      ? []
      : collectionOf({ Collection: { ...page, text: first } }, words),
    Array.filter((id) => !NOT_IN_FIRST_SET.has(id))
  );
};

const expanding = (wiki: WikiFile, words: Vocabulary) => {
  const version = firstVersion(wiki, words);
  const evolutions = pipe(
    version,
    Array.filter((id) =>
      pipe(
        words.recipes,
        Array.some(
          ({ result, type }) =>
            result === id && (type === "evolution" || type === "union")
        )
      )
    )
  );
  return (draft: Draft): Draft => {
    if (draft.collectedSet === undefined) {
      return draft;
    }
    return {
      ...draft,
      collected: draft.collectedSet === "first-version" ? version : evolutions,
    };
  };
};

const collecting = (id: Catalog.EntityId, { recipes }: Vocabulary): Draft => {
  const curated = COLLECTION[id];
  if (curated !== undefined) {
    return curated;
  }
  const [kind] = id.split(":");
  if (
    pipe(
      recipes,
      Array.some(({ result }) => result === id)
    )
  ) {
    return { run: { evolve: [id] } };
  }
  if (kind === "arcana" || kind === "darkana") {
    return { run: { arcanas: [id] } };
  }
  if (kind === "weapon" || kind === "passive") {
    return { run: { items: [{ item: id, level: 1 }] } };
  }
  return { gaps: [PENDING], unverified: true };
};

const statusOf = (
  { gaps }: Route,
  isUnverified: boolean
): Catalog.Verification["status"] => {
  if (isUnverified) {
    return "unverified";
  }
  return Array.isReadonlyArrayEmpty(gaps) ? "verified" : "partial";
};

interface SecretRow {
  readonly code: string;
  readonly hint: string;
  readonly pack: Catalog.PackId;
  readonly unlocks: readonly Catalog.EntityId[];
}

/** Where each table of the Secrets page starts. */
const SECRET_SECTIONS = [
  ["===Base game===", "base"],
  ["====Ode to Castlevania====", "castlevania"],
  ["====Emerald Diorama====", "emerald-diorama"],
] as const;

const unlockedBy = (
  cell: string,
  { lookup }: Vocabulary
): readonly Catalog.EntityId[] =>
  pipe(
    [...cell.matchAll(/\{\{[Ss]link\|(?<body>[^}]+)\}\}/gu)],
    Array.map(({ groups }) => {
      const [name = "", ...options] = (groups?.body ?? "").split("|");
      const link = pipe(
        options,
        Array.findFirst((option) => option.startsWith("link=")),
        Option.getOrUndefined
      )?.slice("link=".length);
      return (
        SECRET_UNLOCKS[name] ??
        lookup((link ?? name).replace(/ \([^)]*\)$/u, ""), [
          "character",
          "weapon",
          "relic",
        ])
      );
    }),
    Array.filter((id) => id !== undefined)
  );

const secretRows = (
  wiki: WikiFile,
  words: Vocabulary
): readonly SecretRow[] => {
  const page = wiki.Secrets?.text ?? "";
  return pipe(
    SECRET_SECTIONS,
    Array.flatMap(([heading, pack]) => {
      const start = page.indexOf(heading);
      if (start === -1) {
        throw new Error(`Secretos: falta la sección ${heading}`);
      }
      const next = page.indexOf("\n==", start + heading.length);
      return pipe(
        tables(page.slice(start, next === -1 ? undefined : next)),
        Array.flatten,
        Array.map((cells) => ({
          code: plain(cells[0] ?? ""),
          // Base secrets carry their spell in the second column.
          hint: plain(cells.at(-2) ?? ""),
          pack,
          unlocks: unlockedBy(cells.at(-1) ?? "", words),
        })),
        Array.filter(({ code }) => code !== "")
      );
    })
  );
};

const note = <K, V>(map: Map<K, V[]>, key: K, value: V) =>
  map.set(key, [...(map.get(key) ?? []), value]);

export const objectivesOf = (
  achievements: readonly Listed[],
  rewardOf: (achievement: SteamAchievement) => Reward,
  wiki: WikiFile,
  words: Vocabulary
): readonly Catalog.Objective[] => {
  const { entities, recipes } = words;
  const expand = expanding(wiki, words);
  const drafts = pipe(
    achievements,
    Array.map((achievement) => {
      const found =
        ACHIEVEMENTS[achievement.api_name] ??
        readCondition(achievement.description, words);
      const extra = EXTRA_NEEDS[achievement.api_name];
      const draft =
        found === undefined
          ? undefined
          : expand({
              ...found,
              ...(extra !== undefined && {
                needs: [...(found.needs ?? []), ...extra],
              }),
            });
      const reward = rewardOf(achievement);
      const relic = pipe(
        reward.grants,
        Array.findFirst((id) => id.startsWith("relic:")),
        Option.getOrUndefined
      );
      const collects = draft?.collects ?? relic;
      return {
        ...achievement,
        draft: draft ?? { gaps: [PENDING], unverified: true },
        id: `achievement:${achievement.api_name}` as const,
        reward,
        ...(collects !== undefined && { collects }),
      };
    })
  );
  const secrets = secretRows(wiki, words);

  const granters = new Map<Catalog.EntityId, string[]>();
  const revealers = new Map<Catalog.EntityId, Catalog.ObjectiveId[]>();
  for (const { id, reward } of drafts) {
    for (const grant of reward.grants) {
      note(granters, grant, id);
    }
    for (const reveal of reward.reveals) {
      note(revealers, reveal, id);
    }
  }
  for (const { code, unlocks } of secrets) {
    for (const unlock of unlocks) {
      const id: Catalog.ObjectiveId = `secret:${code}`;
      if (unlock.startsWith("character:")) {
        note(revealers, unlock, id);
      } else {
        note(granters, unlock, id);
      }
    }
  }

  const byId = new Map(
    pipe(
      entities,
      Array.map((entity) => [entity.id, entity])
    )
  );
  const collection = collectionOf(wiki, words);
  const collectors = new Map<Catalog.EntityId, Catalog.ObjectiveId>(
    pipe(
      collection,
      Array.map((id) => [id, `collection:${id.replace(":", "-")}` as const])
    )
  );
  const claimed = new Set<Catalog.EntityId>();
  for (const { collects, id } of drafts) {
    if (collects !== undefined && !claimed.has(collects)) {
      claimed.add(collects);
      collectors.set(collects, id);
    }
  }
  const resolve = resolver({
    collectors,
    entities: byId,
    granters,
    recipes: new Map(
      pipe(
        recipes,
        Array.map((recipe) => [recipe.result, recipe])
      )
    ),
  });
  const pageOf = (id: Catalog.EntityId) => byId.get(id)?.sources ?? [];

  const taken = new Set<Catalog.EntityId>();

  const fromSteam = pipe(
    drafts,
    Array.map((item): Catalog.Objective => {
      const { api_name, collects, draft, es, id, name, order, pack, reward } =
        item;
      const route = resolve(draft, id);
      const isEntry =
        collects !== undefined &&
        collection.includes(collects) &&
        !taken.has(collects);
      if (isEntry) {
        taken.add(collects);
      }
      const isUnlock = reward.grants.length + reward.reveals.length > 0;
      return {
        ...(isEntry && { collects }),
        facets: [
          "achievement",
          ...(isUnlock ? (["unlock"] as const) : []),
          ...(isEntry ? (["collection"] as const) : []),
        ],
        grants: reward.grants,
        id,
        luck: draft.luck ?? "none",
        ...(route.menu !== undefined && { menu: route.menu }),
        name: officialName(name),
        nameEs: officialName(es.name),
        order,
        pack,
        requires: route.requires,
        reveals: reward.reveals,
        ...(route.run !== undefined && { run: route.run }),
        sources: ["steam:achievements", "wiki:Achievements", ...pagesOf(draft)],
        spoiler: false,
        steamApiName: api_name,
        steps: route.steps,
        trigger: draft.trigger ?? es.description,
        verification: {
          gaps: route.gaps,
          status: statusOf(route, draft.unverified === true),
        },
      };
    })
  );

  const nameOf = (id: Catalog.EntityId) => {
    const entity = byId.get(id);
    return entity?.nameEs ?? entity?.name ?? id;
  };

  const purchases = pipe(
    entities,
    Array.filter(({ initial, kind }) => kind === "character" && !initial),
    Array.map((entity, index): Catalog.Objective => {
      const { id, name, nameEs, pack, price, sources } = entity;
      const from = pipe(revealers.get(id) ?? [], Array.map(done));
      const label = nameEs ?? name;
      return {
        facets: ["unlock"],
        grants: [id],
        id: `purchase:${slug(name)}`,
        luck: "none",
        menu: {
          action: "buy-character",
          target: id,
          ...(price !== undefined && { price }),
        },
        name,
        ...(nameEs !== undefined && { nameEs }),
        order: 1000 + index,
        pack,
        requires: from.length > 1 ? any(...from) : { _tag: "all", of: from },
        reveals: [],
        sources: ["wiki:Characters", ...sources],
        spoiler: pipe(
          from,
          Array.some(({ _tag, ...rest }) =>
            "id" in rest ? rest.id.startsWith("secret:") : false
          )
        ),
        steps: [`Compra a ${label} en la pantalla de selección de personaje.`],
        trigger: `Compra a ${label}.`,
        verification: {
          gaps: price === undefined ? ["La fuente no da el precio."] : [],
          status: price === undefined ? "partial" : "verified",
        },
      };
    })
  );

  const entries = pipe(
    collection,
    Array.map((id, index) => ({ id, index })),
    Array.filter(({ id }) => !taken.has(id)),
    Array.map(({ id, index }): Catalog.Objective => {
      const draft = collecting(id, words);
      const self = `collection:${id.replace(":", "-")}` as const;
      const route = resolve(draft, self);
      const entity = byId.get(id);
      return {
        collects: id,
        facets: ["collection"],
        grants: [],
        id: self,
        luck: draft.luck ?? "none",
        name: entity?.name ?? id,
        ...(entity?.nameEs !== undefined && { nameEs: entity.nameEs }),
        order: 2000 + index,
        pack: entity?.pack ?? "base",
        ...(ALSO_PACKS[id] !== undefined && { alsoPacks: ALSO_PACKS[id] }),
        requires: route.requires,
        reveals: [],
        ...(route.run !== undefined && { run: route.run }),
        ...(route.menu !== undefined && { menu: route.menu }),
        sources: ["wiki:Collection", ...pageOf(id), ...pagesOf(draft)],
        spoiler: false,
        steps: route.steps,
        trigger: draft.trigger ?? `Consigue ${nameOf(id)} en una partida.`,
        verification: {
          gaps: route.gaps,
          status: statusOf(
            route,
            draft.unverified === true ||
              (COLLECTION[id] === undefined &&
                Array.isReadonlyArrayNonEmpty(route.gaps))
          ),
        },
      };
    })
  );

  const hidden = pipe(
    secrets,
    Array.map(({ code, hint, pack, unlocks }, index): Catalog.Objective => {
      const id = `secret:${code}` as const;
      const draft = SECRETS[code] ?? { gaps: [PENDING], unverified: true };
      const route = resolve(draft, id);
      const reveals = pipe(
        unlocks,
        Array.filter((unlock) => unlock.startsWith("character:"))
      );
      const grants = pipe(
        unlocks,
        Array.filter((unlock) => !unlock.startsWith("character:"))
      );
      return {
        facets: ["secret"],
        grants,
        id,
        luck: draft.luck ?? "none",
        name: Array.isReadonlyArrayNonEmpty(unlocks)
          ? (byId.get(unlocks[0] ?? "")?.name ?? code)
          : code,
        order: 3000 + index,
        pack,
        requires: route.requires,
        reveals,
        ...(route.run !== undefined && { run: route.run }),
        ...(route.menu !== undefined && { menu: route.menu }),
        sources: [
          "wiki:Secrets",
          ...pipe(unlocks, Array.flatMap(pageOf)),
          ...pagesOf(draft),
        ],
        spoiler: true,
        steps: route.steps,
        trigger: draft.trigger ?? `Pista del juego: «${hint}»`,
        verification: {
          gaps: route.gaps,
          status: statusOf(route, draft.unverified === true),
        },
      };
    })
  );

  return [...fromSteam, ...purchases, ...entries, ...hidden];
};
