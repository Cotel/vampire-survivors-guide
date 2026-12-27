import type { Catalog } from "#contracts";

/** Entity ids come from the English name, which the wiki keeps stable. */

export const slug = (name: string): string =>
  name
    .normalize("NFD")
    .replaceAll(/\p{Mn}/gu, "")
    .replaceAll("▯", "o")
    .replaceAll("★", "")
    .replaceAll(/['’!]/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "");

export const entityId = (
  kind: Catalog.EntityKind,
  name: string
): Catalog.EntityId => `${kind}:${slug(name)}`;

/** Key used to match names written differently by each source. */
export const loose = (name: string): string =>
  slug(name).replaceAll("-", "").replaceAll("tiragisu", "tirajisu");

const DISAMBIGUATION = / \((?:item|weapon|stage|character|pickup)\)$/u;

export const pageName = (title: string): string =>
  title.replace(DISAMBIGUATION, "");
