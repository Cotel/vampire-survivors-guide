import { Array, Schema } from "effect";

/**
 * Data contract for the Vampire Survivors catalog.
 *
 * - An `Entity` is something the game has (a character, a weapon, a stage...).
 * - An `Objective` is one unique milestone towards 100 %. It counts once in the
 *   global total, even when it belongs to several counters (`facets`).
 * - `requires` is what must be true BEFORE the run starts.
 * - `run` is what must happen DURING one run. `menu` is what is done outside runs.
 *
 * Progress uses one id space (`EntryId`) for three kinds of fact:
 * - an `ObjectiveId` marked = that milestone is done;
 * - an `EntityId` marked = the player can use that entity now;
 * - a `StepId` marked = that part of a goal is done. It never counts by itself.
 * A done objective implies every entity in its `grants`. `reveals` implies
 * nothing usable: the character is on sale, but still has to be bought.
 *
 * The planner only needs `requires`, `run`, `menu`, `luck`, `grants` and
 * `verification`.
 */

export const SCHEMA_VERSION = 1;

const ENTITY_ID =
  /^(?:character|weapon|passive|arcana|darkana|relic|pickup|stage|survarot|adventure|feature):[a-z0-9-]+$/u;
const OBJECTIVE_ID =
  /^(?:achievement|collection|secret|purchase):[A-Za-z0-9_-]+$/u;
const STEP_ID = /^completed:[a-z0-9-]+$/u;

/** `<kind>:<slug>`, e.g. `weapon:magic-wand`. Stable across catalog versions. */
export const EntityId = Schema.String.check(Schema.isPattern(ENTITY_ID));
export type EntityId = typeof EntityId.Type;

/** `<achievement|collection|secret|purchase>:<slug>`. */
export const ObjectiveId = Schema.String.check(Schema.isPattern(OBJECTIVE_ID));
export type ObjectiveId = typeof ObjectiveId.Type;

/**
 * `completed:<character slug>`: some stage has been completed with them. Goals
 * whose `cumulative.metric` is `complete` need one for each character.
 */
export const StepId = Schema.String.check(Schema.isPattern(STEP_ID));
export type StepId = typeof StepId.Type;

export const completedWith = (character: EntityId): StepId =>
  `completed:${character.slice(character.indexOf(":") + 1)}`;

/**
 * Any of the three. It is one pattern and not a `Schema.Union`: a profile has
 * more than a thousand, and a union tries its members one by one for each.
 */
export const EntryId = Schema.String.check(
  Schema.isPattern(
    new RegExp(
      Array.join(
        Array.map([ENTITY_ID, OBJECTIVE_ID, STEP_ID], ({ source }) => source),
        "|"
      ),
      "u"
    )
  )
);
export type EntryId = typeof EntryId.Type;

export const PackId = Schema.Literals([
  "base",
  "moonspell",
  "foscari",
  "emergency-meeting",
  "operation-guns",
  "castlevania",
  "emerald-diorama",
  "ante-chamber",
  "bloodmoon",
]);
export type PackId = typeof PackId.Type;

export const Pack = Schema.Struct({
  id: PackId,
  name: Schema.String,
  /** The app the player must own on Steam. */
  steamAppId: Schema.Int,
});
export type Pack = typeof Pack.Type;

export const Source = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  url: Schema.String,
  /** Immutable revision (wiki `oldid`) when the source has one. */
  revision: Schema.optionalKey(Schema.Int),
  updatedAt: Schema.optionalKey(Schema.String),
  retrievedAt: Schema.String,
});
export type Source = typeof Source.Type;

export const EntityKind = Schema.Literals([
  "character",
  "weapon",
  "passive",
  "arcana",
  "darkana",
  "relic",
  "pickup",
  "stage",
  "survarot",
  "adventure",
  /** Something an achievement grants that is not an item: hyper mode, rerolls, coins... */
  "feature",
]);
export type EntityKind = typeof EntityKind.Type;

export const Entity = Schema.Struct({
  id: EntityId,
  kind: EntityKind,
  name: Schema.String,
  /** Only from an official localisation. Absent = show `name`. */
  nameEs: Schema.optionalKey(Schema.String),
  pack: PackId,
  /** Id used inside the game's save file. Absent when no source gives it. */
  gameId: Schema.optionalKey(Schema.String),
  /** Available in a brand-new profile that owns the pack. */
  initial: Schema.Boolean,
  /** Characters only. */
  startingWeapons: Schema.optionalKey(Schema.Array(EntityId)),
  /** Characters only: base price in coins, before the per-purchase increase. */
  price: Schema.optionalKey(Schema.Int),
  /** Stages only: minutes until the Reaper. */
  timeLimit: Schema.optionalKey(Schema.Int),
  /** Stages only: items lying on the map, which do not use a level-up choice. */
  stageItems: Schema.optionalKey(Schema.Array(EntityId)),
  /** Weapons and passives only. */
  maxLevel: Schema.optionalKey(Schema.Int),
  sources: Schema.Array(Schema.String),
});
export type Entity = typeof Entity.Type;

/** How a weapon is obtained from others. */
export const Recipe = Schema.Struct({
  id: Schema.String,
  /**
   * evolution: replaces the base. union: merges several and frees slots.
   * gift: adds the result and keeps the base. morph: depends on the character.
   */
  type: Schema.Literals(["evolution", "union", "gift", "morph"]),
  result: EntityId,
  /** Consumed on evolution/union. All at `level` (or their max when absent). */
  bases: Schema.Array(
    Schema.Struct({ item: EntityId, level: Schema.optionalKey(Schema.Int) })
  ),
  /** Must be held, are not consumed. `maxed` = needs its max level. */
  catalysts: Schema.Array(
    Schema.Struct({ item: EntityId, maxed: Schema.Boolean })
  ),
  /** Free-text extra condition the fields cannot express, in English. */
  note: Schema.optionalKey(Schema.String),
  sources: Schema.Array(Schema.String),
});
export type Recipe = typeof Recipe.Type;

export const Mode = Schema.Literals([
  "hyper",
  "inverse",
  "hurry",
  "endless",
  "arcanas",
  "darkanas",
  "limit-break",
  "random-events",
  "random-level-ups",
]);
export type Mode = typeof Mode.Type;

/**
 * True before the run starts. `all` and `any` nest.
 * - `entity`: the player can already use it.
 * - `count` of "collection": done objectives with the `collection` facet.
 * - `count` of "hyper-stages": usable entities named `feature:hyper-<stage>`,
 *   the five normal stages. DLC ones are `feature:dlc-hyper-<stage>`.
 */
export type Requirement =
  | { readonly _tag: "entity"; readonly id: EntityId }
  | { readonly _tag: "objective"; readonly id: ObjectiveId }
  | {
      readonly _tag: "count";
      readonly of: "collection" | "hyper-stages";
      readonly atLeast: number;
    }
  | { readonly _tag: "all"; readonly of: readonly Requirement[] }
  | { readonly _tag: "any"; readonly of: readonly Requirement[] };

export const Requirement: Schema.Codec<Requirement> = Schema.Union([
  Schema.TaggedStruct("entity", { id: EntityId }),
  Schema.TaggedStruct("objective", { id: ObjectiveId }),
  Schema.TaggedStruct("count", {
    of: Schema.Literals(["collection", "hyper-stages"]),
    atLeast: Schema.Int,
  }),
  Schema.TaggedStruct("all", {
    of: Schema.Array(
      Schema.suspend((): Schema.Codec<Requirement> => Requirement)
    ),
  }),
  Schema.TaggedStruct("any", {
    of: Schema.Array(
      Schema.suspend((): Schema.Codec<Requirement> => Requirement)
    ),
  }),
]);

/** Progress kept by the game across runs: it can advance without completing. */
export const Cumulative = Schema.Struct({
  metric: Schema.Literals([
    "defeat",
    "find",
    "heal",
    "damage",
    "deaths",
    "destroy",
    /** Stages completed, one with EACH of the listed characters. */
    "complete",
  ]),
  /** Enemy, pickup or weapon being counted. Absent = any. */
  subject: Schema.optionalKey(Schema.String),
  target: Schema.Int,
  /** The whole target fits in one run. Absent = only progress is promised. */
  oneRun: Schema.optionalKey(Schema.Boolean),
  /**
   * What one run adds for sure, with evidence, whichever listed character and
   * stage is used: by `minMinute`, or by the end when that is absent. Absent =
   * unknown.
   */
  perRun: Schema.optionalKey(Schema.Int),
});
export type Cumulative = typeof Cumulative.Type;

/**
 * Everything that must hold in ONE run. Absent field = no restriction.
 * Whatever a listed mode, stage or character needs is already in `requires`.
 */
export const RunSpec = Schema.Struct({
  /** Like `requires`, but may also be met during this same run. */
  during: Schema.optionalKey(Requirement),
  /** Any one of these. */
  characters: Schema.optionalKey(Schema.Array(EntityId)),
  /** Any one of these. */
  stages: Schema.optionalKey(Schema.Array(EntityId)),
  modes: Schema.optionalKey(Schema.Array(Mode)),
  /** The run must reach this minute. Absent = no known time. */
  minMinute: Schema.optionalKey(Schema.Finite),
  minLevel: Schema.optionalKey(Schema.Int),
  /** All of these, held at `level` (1 = just hold it). */
  items: Schema.optionalKey(
    Schema.Array(Schema.Struct({ item: EntityId, level: Schema.Int }))
  ),
  /** All of these evolved/united/gifted. See `recipes`. */
  evolve: Schema.optionalKey(Schema.Array(EntityId)),
  /** Equip before starting. */
  arcanas: Schema.optionalKey(Schema.Array(EntityId)),
  /** Upper bound on weapons held, the starting one included. */
  maxWeapons: Schema.optionalKey(Schema.Int),
  /**
   * The objective dictates the whole run (no kills, stand still, a fixed build):
   * do not bundle it with others.
   */
  exclusive: Schema.optionalKey(Schema.Boolean),
  cumulative: Schema.optionalKey(Cumulative),
});
export type RunSpec = typeof RunSpec.Type;

export const MenuAction = Schema.Struct({
  action: Schema.Literals([
    "buy-character",
    "cast-spell",
    "play-adventure",
    "other",
  ]),
  target: Schema.optionalKey(EntityId),
  price: Schema.optionalKey(Schema.Int),
  spell: Schema.optionalKey(Schema.String),
});
export type MenuAction = typeof MenuAction.Type;

export const Facet = Schema.Literals([
  "achievement",
  "unlock",
  "collection",
  "secret",
]);
export type Facet = typeof Facet.Type;

export const Verification = Schema.Struct({
  /**
   * verified: route comes from the cited sources and is fully modelled.
   * partial: usable, but something in `gaps` is missing.
   * unverified: no usable route. The planner must not schedule it.
   */
  status: Schema.Literals(["verified", "partial", "unverified"]),
  gaps: Schema.Array(Schema.String),
});
export type Verification = typeof Verification.Type;

export const Objective = Schema.Struct({
  id: ObjectiveId,
  name: Schema.String,
  /** Official Steam localisation when there is one. */
  nameEs: Schema.optionalKey(Schema.String),
  pack: PackId,
  /**
   * Other DLCs it cannot be done without. It counts only for players who have
   * them all, besides `pack`.
   */
  alsoPacks: Schema.optionalKey(Schema.NonEmptyArray(PackId)),
  /** Counters this milestone adds to. The global total counts it once. */
  facets: Schema.NonEmptyArray(Facet),
  /** Position in the game's own list, for a stable order. */
  order: Schema.Int,
  /** Steam `api_name`, the key returned by GetPlayerAchievements. */
  steamApiName: Schema.optionalKey(Schema.String),
  /** Condition in English. */
  trigger: Schema.String,
  /** Usable by the player from then on. */
  grants: Schema.Array(EntityId),
  /** `grants` already work in the run that earns them. Absent = no evidence. */
  usableInRun: Schema.optionalKey(Schema.Boolean),
  /** Put on sale by this milestone; usable after its `purchase:` objective. */
  reveals: Schema.Array(EntityId),
  /** Collection entry recorded by this milestone. */
  collects: Schema.optionalKey(EntityId),
  requires: Requirement,
  run: Schema.optionalKey(RunSpec),
  menu: Schema.optionalKey(MenuAction),
  /**
   * none: always achievable by playing the route. some: needs normal drops or
   * repeat tries. exceptional: rare chance; show it as a bonus, never as a goal.
   */
  luck: Schema.Literals(["none", "some", "exceptional"]),
  /** Ordered instructions in English. */
  steps: Schema.Array(Schema.String),
  /** Hide name and steps until the player opens it (decision 10). */
  spoiler: Schema.Boolean,
  verification: Verification,
  sources: Schema.NonEmptyArray(Schema.String),
});
export type Objective = typeof Objective.Type;

/** Build advice per character. From Bioness; a preference, never a requirement. */
export const Build = Schema.Struct({
  character: EntityId,
  label: Schema.String,
  weapons: Schema.Array(EntityId),
  passives: Schema.Array(EntityId),
  arcanas: Schema.Array(EntityId),
  /** Names in the source that match no catalog entity. */
  unresolved: Schema.Array(Schema.String),
  sources: Schema.Array(Schema.String),
});
export type Build = typeof Build.Type;

export const Rating = Schema.Struct({
  item: EntityId,
  /** 0 (worst) to 1 (best), normalised from the source's scale. */
  score: Schema.Finite,
  original: Schema.String,
  sources: Schema.Array(Schema.String),
});
export type Rating = typeof Rating.Type;

/**
 * How an import recognises an entry. `save.list` is a top-level key of the
 * SaveData JSON; the entry is met when that array contains `save.id`.
 */
export const Binding = Schema.Struct({
  entryId: EntryId,
  steam: Schema.optionalKey(Schema.String),
  save: Schema.optionalKey(
    Schema.Struct({
      list: Schema.Literals([
        "BoughtCharacters",
        "UnlockedCharacters",
        "UnlockedWeapons",
        "UnlockedStages",
        "UnlockedHypers",
        "CollectedWeapons",
        "CollectedItems",
        "Secrets",
      ]),
      id: Schema.String,
    })
  ),
  /**
   * The lifetime totals in SaveData that add up to this entry's `cumulative`.
   * Only when they count towards it wherever they were earned: then its
   * `stages` say where to go, not a condition. Leave out doubtful ids.
   */
  counts: Schema.optionalKey(
    Schema.Struct({
      list: Schema.Literals(["KillCount", "PickupCount"]),
      ids: Schema.NonEmptyArray(Schema.String),
    })
  ),
});
export type Binding = typeof Binding.Type;

/** Something known to be missing from the catalog as a whole. */
export const Gap = Schema.Struct({
  id: Schema.String,
  scope: Schema.String,
  description: Schema.String,
  /** While it is open nobody can certify a real 100 %. Absent = just a note. */
  blocksCertification: Schema.optionalKey(Schema.Boolean),
});
export type Gap = typeof Gap.Type;

export const Catalog = Schema.Struct({
  schemaVersion: Schema.Literal(SCHEMA_VERSION),
  /** `<game version>+<date>`; changes on every regenerated catalog. */
  catalogVersion: Schema.String,
  gameVersion: Schema.String,
  platform: Schema.Literal("steam"),
  packs: Schema.Array(Pack),
  sources: Schema.Array(Source),
  entities: Schema.Array(Entity),
  recipes: Schema.Array(Recipe),
  objectives: Schema.Array(Objective),
  builds: Schema.Array(Build),
  ratings: Schema.Array(Rating),
  bindings: Schema.Array(Binding),
  gaps: Schema.Array(Gap),
});
export type Catalog = typeof Catalog.Type;
