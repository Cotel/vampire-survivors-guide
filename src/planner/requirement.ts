/**
 * One shape for every condition: "at least `count` of these".
 * `all` is every one, `any` is one, and "50 collection entries" is 50 of them.
 */
export type Condition =
  | { readonly fact: string }
  | { readonly count: number; readonly of: readonly Condition[] };

export type Has = (fact: string) => boolean;

export const fact = (id: string): Condition => ({ fact: id });
export const all = (of: readonly Condition[]): Condition => ({
  count: of.length,
  of,
});
export const any = (of: readonly Condition[]): Condition => ({ count: 1, of });
export const always = all([]);

export const holds = (condition: Condition, has: Has): boolean => {
  if ("fact" in condition) {
    return has(condition.fact);
  }
  let missing = condition.count;
  for (const child of condition.of) {
    if (missing <= 0) {
      return true;
    }
    if (holds(child, has)) {
      missing -= 1;
    }
  }
  return missing <= 0;
};

/** Facts that could still help: parts that already hold ask for nothing. */
export const openFacts = (
  condition: Condition,
  has: Has
): readonly string[] => {
  if (holds(condition, has)) {
    return [];
  }
  return "fact" in condition
    ? [condition.fact]
    : condition.of.flatMap((child) => openFacts(child, has));
};

export interface Missing {
  /** Cost of the worst fact needed. Infinity when it cannot be met. */
  readonly cost: number;
  readonly facts: readonly string[];
}

const byCost = (left: Missing, right: Missing) =>
  left.cost === right.cost
    ? left.facts.length - right.facts.length
    : left.cost - right.cost;

/** The cheapest set of facts that would make the condition hold. */
export const missingFor = (
  condition: Condition,
  has: Has,
  costOf: (fact: string) => number
): Missing => {
  if ("fact" in condition) {
    return has(condition.fact)
      ? { cost: 0, facts: [] }
      : { cost: costOf(condition.fact), facts: [condition.fact] };
  }
  if (condition.of.length < condition.count) {
    return { cost: Number.POSITIVE_INFINITY, facts: [] };
  }
  const chosen = condition.of
    .map((child) => missingFor(child, has, costOf))
    .toSorted(byCost)
    .slice(0, condition.count);
  return {
    cost: Math.max(0, ...chosen.map(({ cost }) => cost)),
    facts: [...new Set(chosen.flatMap(({ facts }) => facts))],
  };
};
