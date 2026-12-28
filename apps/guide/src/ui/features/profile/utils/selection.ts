import { Array } from "effect";

import type { Progress } from "#contracts";

export const sameIds = (
  one: readonly string[],
  other: readonly string[]
): boolean =>
  one.length === other.length && Array.every(one, (id) => other.includes(id));

/** The live copy may show it even when the answer to the request was lost. */
export const isSavedAs = (
  setup: Progress.Setup | null,
  dlcs: readonly string[]
): boolean => setup !== null && sameIds(setup.dlcs, dlcs);
