import { Array, Option, pipe } from "effect";

import type { Catalog } from "#contracts";

import { COUNTS } from "../../curated/counts.ts";
import { SAVED_DARKANAS, SAVED_SECRETS } from "../../curated/saveIds.ts";

type SavePlace = NonNullable<Catalog.Binding["save"]>;

const arcanaNumber = ({ gameId = "", id }: Catalog.Entity) => {
  const number = /^T(?<number>\d{2})_/u.exec(gameId)?.groups?.number;

  return number === undefined ? SAVED_DARKANAS[id] : String(Number(number));
};

/** The wiki gives several codes for what the game keeps as several items. */
const codesOf = ({ gameId = "" }: Catalog.Entity) =>
  gameId.match(/\w+(?=<br\/>|\s|$)/gu) ?? [];

/**
 * Lists that say the player has it. Arcanas have no list of collected ones, so
 * the game can only fill in its Collection with the unlocked ones.
 */
const placesOfEntity = (entity: Catalog.Entity): readonly SavePlace[] => {
  const { kind } = entity;
  const inList = (list: SavePlace["list"]): readonly SavePlace[] =>
    pipe(
      codesOf(entity),
      Array.map((id) => ({ id, list }))
    );

  if (kind === "arcana" || kind === "darkana") {
    const id = arcanaNumber(entity);

    return id === undefined ? [] : [{ id, list: "UnlockedArcanas" }];
  }

  if (kind === "character") {
    // Those found in a coffin can be played without buying them.
    return [...inList("BoughtCharacters"), ...inList("OpenedCoffins")];
  }

  if (kind === "weapon" || kind === "passive") {
    return inList("CollectedWeapons");
  }

  return kind === "pickup" || kind === "relic" ? inList("CollectedItems") : [];
};

const isPurchase = ({ menu }: Catalog.Objective) =>
  menu?.action === "buy-character";

/** The entity whose possession is the whole goal. */
const ownedBy = (objective: Catalog.Objective) =>
  isPurchase(objective) ? objective.menu?.target : objective.collects;

const inSave =
  (entryId: Catalog.EntryId) =>
  (save: SavePlace): Catalog.Binding => ({ entryId, save });

/** How an import recognises each entry. One in several places has several. */
export const bindingsOf = (
  entities: readonly Catalog.Entity[],
  objectives: readonly Catalog.Objective[]
): readonly Catalog.Binding[] => {
  const entityById = new Map(
    Array.map(entities, (entity) => [entity.id, entity] as const)
  );

  const placesOf = (objective: Catalog.Objective): readonly SavePlace[] => {
    if (objective.facets.includes("secret")) {
      const code = objective.id.slice("secret:".length);

      return [{ id: SAVED_SECRETS[code] ?? code, list: "Secrets" }];
    }

    return pipe(
      Option.fromNullishOr(ownedBy(objective)),
      Option.flatMap((id) => Option.fromNullishOr(entityById.get(id))),
      Option.match({ onNone: () => [], onSome: placesOfEntity })
    );
  };

  const ofObjectives = Array.flatMap(objectives, (objective) => {
    const { id, steamApiName } = objective;
    const found: readonly Catalog.Binding[] =
      steamApiName === undefined
        ? Array.map(placesOf(objective), inSave(id))
        : [
            {
              entryId: id,
              save: { id: steamApiName, list: "Achievements" },
              steam: steamApiName,
            },
          ];
    const counts = COUNTS[id];

    return counts === undefined
      ? found
      : Array.map(found, (binding) => ({ ...binding, counts }));
  });

  /**
   * Whatever else those lists can have stands for itself. That includes the
   * item an achievement collects: having it may not be all the achievement asks.
   */
  const spokenFor = new Set(
    pipe(
      objectives,
      Array.filter(({ steamApiName }) => steamApiName === undefined),
      Array.map(ownedBy)
    )
  );
  const ofEntities = pipe(
    entities,
    Array.filter(({ id }) => !spokenFor.has(id)),
    Array.flatMap((entity) =>
      Array.map(placesOfEntity(entity), inSave(entity.id))
    )
  );

  return [...ofObjectives, ...ofEntities];
};
