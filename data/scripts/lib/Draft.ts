import type { Catalog } from "#contracts";

/** A route before its requirements and preparation steps are worked out. */
export interface Draft {
  /** Collection entries that must be recorded before; any run will do. */
  readonly collected?: readonly Catalog.EntityId[];
  /** Same, for a whole set that the wiki defines. */
  readonly collectedSet?: "first-evolutions" | "first-version";
  readonly collects?: Catalog.EntityId;
  readonly gaps?: readonly string[];
  readonly luck?: Catalog.Objective["luck"];
  readonly menu?: Catalog.MenuAction;
  /** Extra requirements that do not follow from `run`. */
  readonly needs?: readonly Catalog.Requirement[];
  /** Wiki pages behind the route, besides those of what it gives. */
  readonly pages?: readonly string[];
  readonly run?: Catalog.RunSpec;
  /** What to do, after choosing character, stage and modes. */
  readonly steps?: readonly string[];
  /** Replaces the official text when it is cut or vague. */
  readonly trigger?: string;
  readonly unverified?: boolean;
}

export const usable = (id: Catalog.EntityId): Catalog.Requirement => ({
  _tag: "entity",
  id,
});

export const done = (id: Catalog.ObjectiveId): Catalog.Requirement => ({
  _tag: "objective",
  id,
});

export const all = (
  ...of: readonly Catalog.Requirement[]
): Catalog.Requirement => ({ _tag: "all", of });

export const any = (
  ...of: readonly Catalog.Requirement[]
): Catalog.Requirement => ({ _tag: "any", of });

export const count = (
  of: "collection" | "hyper-stages",
  atLeast: number
): Catalog.Requirement => ({ _tag: "count", atLeast, of });
