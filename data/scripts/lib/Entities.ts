import { Array, Option, pipe, Record } from "effect";

import type { Catalog } from "#contracts";

import {
  EXCLUDED_PAGES,
  EXTRA_ENTITIES,
  INITIAL,
  STAGE_ITEMS,
  STARTING_WEAPONS,
} from "../../curated/entities.ts";
import type { WikiFile } from "./Cache.ts";
import { entityId, loose, pageName } from "./Names.ts";
import { infoboxes, linked, plain } from "./Wiki.ts";
import type { Infobox } from "./Wiki.ts";

const PACKS: Readonly<Record<string, Catalog.PackId>> = {
  ac: "ante-chamber",
  bm: "bloodmoon",
  ed: "emerald-diorama",
  em: "emergency-meeting",
  lm: "moonspell",
  oc: "castlevania",
  og: "operation-guns",
  tf: "foscari",
};

const KINDS: Readonly<Record<string, Catalog.EntityKind>> = {
  Arcana: "arcana",
  Character: "character",
  "Passive item": "passive",
  Pickup: "pickup",
  Relic: "relic",
  Stage: "stage",
  Weapon: "weapon",
};

export interface Page {
  readonly box: Infobox;
  readonly entity: Catalog.Entity;
  readonly text: string;
  readonly title: string;
}

const kindOf = ({ fields, kind }: Infobox): Catalog.EntityKind | undefined =>
  fields.type?.toLowerCase() === "darkana" ? "darkana" : KINDS[kind];

const integer = (text = ""): number | undefined => {
  const digits = text.replaceAll(/[,\s]/gu, "");
  return /^\d+$/u.test(digits) ? Number(digits) : undefined;
};

/** `weapon`, `weapon1`, `weapon2`... of a character, without selectors' notes. */
const startingNames = (fields: Infobox["fields"]): readonly string[] =>
  pipe(
    ["weapon", "weapon1", "weapon2", "weapon3", "weapon4"],
    Array.flatMap((key) => {
      const raw = fields[key] ?? "";
      const links = linked(raw);
      return Array.isReadonlyArrayNonEmpty(links)
        ? links
        : plain(raw).split(/;\s*/u);
    }),
    Array.map((name) => name.trim()),
    Array.filter((name) => name !== "" && name !== "No" && name !== "N/A"),
    Array.dedupe
  );

/** Some infoboxes leave the pack to the banner above them. */
const packOf = (fields: Infobox["fields"], text: string): Catalog.PackId =>
  PACKS[
    fields.dlc ?? /\{\{DLC Content\|(?<dlc>\w+)/u.exec(text)?.groups?.dlc ?? ""
  ] ?? "base";

/** The fields that only one or two kinds have. */
const detailsOf = (
  id: Catalog.EntityId,
  kind: Catalog.EntityKind,
  fields: Infobox["fields"],
  text: string
): Partial<Catalog.Entity> => {
  if (kind === "character") {
    // Some infoboxes lack the cost that the text gives.
    const price =
      integer(fields.cost) ??
      integer(
        /purchased for \{\{Cost\|(?<cost>[\d,]+)\}\}/u.exec(text)?.groups?.cost
      );
    return {
      ...(price !== undefined && { price }),
      startingWeapons:
        STARTING_WEAPONS[id] ??
        pipe(
          startingNames(fields),
          Array.map((weapon) => entityId("weapon", pageName(weapon)))
        ),
    };
  }
  if (kind === "stage") {
    const timeLimit = integer(fields.time?.replace(/:00$/u, ""));
    return timeLimit === undefined ? {} : { timeLimit };
  }
  const maxLevel = integer(fields["max-level"]);
  return maxLevel === undefined || (kind !== "weapon" && kind !== "passive")
    ? {}
    : { maxLevel };
};

const describe = (
  title: string,
  box: Infobox,
  text: string
): Catalog.Entity | undefined => {
  const kind = kindOf(box);
  if (
    kind === undefined ||
    EXCLUDED_PAGES.has(title) ||
    box.fields.adventure === "Yes"
  ) {
    return undefined;
  }
  const { fields } = box;
  const name = fields["arcana name"] ?? pageName(title);
  const id = entityId(kind, name);
  const gameId = fields.id ?? "";
  return {
    id,
    initial: INITIAL.has(id),
    kind,
    name: name.replace(" ★", ""),
    pack: packOf(fields, text),
    ...(gameId !== "" && { gameId }),
    ...detailsOf(id, kind, fields, text),
    sources: [`wiki:${title}`],
  };
};

export const readPages = (wiki: WikiFile): readonly Page[] =>
  pipe(
    Record.toEntries(wiki),
    Array.flatMap(([title, { text }]) =>
      pipe(
        Option.fromNullishOr(infoboxes(text)[0]),
        Option.flatMap((box) =>
          pipe(
            Option.fromNullishOr(describe(title, box, text)),
            Option.map((entity) => ({ box, entity, text, title }))
          )
        ),
        Option.toArray
      )
    )
  );

/** Stages whose floor holds each passive, as written in the passive's page. */
const floorOf = (
  stage: Catalog.EntityId,
  pages: readonly Page[]
): readonly Catalog.EntityId[] =>
  pipe(
    pages,
    Array.filter(({ box, entity }) =>
      pipe(
        plain(box.fields["stage-item"] ?? "").split(/[,.]\s*/u),
        Array.some(
          (name) => name !== "" && entityId("stage", name.trim()) === stage
        ),
        (isListed) => isListed && entity.kind === "passive"
      )
    ),
    Array.map(({ entity }) => entity.id)
  );

export const entitiesOf = (pages: readonly Page[]): readonly Catalog.Entity[] =>
  pipe(
    pages,
    Array.map(({ entity }) => {
      if (entity.kind !== "stage") {
        return entity;
      }
      const stageItems = pipe(
        [...floorOf(entity.id, pages), ...(STAGE_ITEMS[entity.id] ?? [])],
        Array.dedupe
      );
      return { ...entity, stageItems };
    }),
    Array.appendAll(EXTRA_ENTITIES)
  );

/** Finds an entity by any of the names the sources use for it. */
export type Lookup = (
  name: string,
  kinds: readonly Catalog.EntityKind[]
) => Catalog.EntityId | undefined;

export const lookupIn = (
  entities: readonly Catalog.Entity[],
  aliases: Readonly<Record<string, Catalog.EntityId>>
): Lookup => {
  const byName = new Map(
    pipe(
      entities,
      Array.map((entity) => [`${entity.kind}:${loose(entity.name)}`, entity.id])
    )
  );
  const byAlias = new Map(
    pipe(
      Record.toEntries(aliases),
      Array.map(([alias, id]) => [`${id.split(":")[0]}:${loose(alias)}`, id])
    )
  );
  return (name, kinds) =>
    pipe(
      kinds,
      Array.map((kind) => {
        const key = `${kind}:${loose(name)}`;
        return byAlias.get(key) ?? byName.get(key);
      }),
      Array.findFirst((id) => id !== undefined),
      Option.getOrUndefined
    );
};
