import type { Model, Route, Stage } from "./model.ts";
import { SLOTS } from "./model.ts";
import { holds, openFacts } from "./requirement.ts";
import type { Condition } from "./requirement.ts";

/**
 * Exact search for the best run.
 *
 * For each pair of character and stage, goals compete only for item slots. The
 * search takes at once whatever costs nothing, then branches on the rest, and
 * drops a branch when even its optimistic bound cannot beat the best run found.
 */

export interface Setup {
  readonly model: Model;
  /** Facts true when the run starts, without the vetoed ones. */
  readonly has: (fact: string) => boolean;
  /** Extra facts true only inside the run (goals already achieved in it). */
  readonly hasDuring: (fact: string) => boolean;
  readonly routes: readonly Route[];
  readonly characters: readonly string[];
  readonly stages: readonly string[];
  /** Characters that start with one of these are out. */
  readonly banned: ReadonlySet<string>;
  /** Goals out of reach today, to count how many a run makes possible. */
  readonly blocked: ReadonlyMap<string, readonly Condition[]>;
  readonly priority: "count" | "opens";
  readonly maxMinute: number;
  /** Set when a run is under way: what is carried, and the fixed modes. */
  readonly held?: {
    readonly weapons: readonly string[];
    readonly passives: readonly string[];
    readonly arcanas: readonly string[];
    readonly modes: readonly Route["modes"][number][];
  };
  readonly budget: Budget;
}

/** Shared by the searches of one request. Counts nodes, so it is repeatable. */
export interface Budget {
  nodes: number;
  readonly limit: number;
  /** Some search had to stop before proving its answer. */
  exhausted: boolean;
}

export interface Found {
  readonly character: string;
  readonly stage: string;
  readonly routes: readonly Route[];
  readonly opens: readonly string[];
  readonly minute: number;
}

/** Weapon, passive and arcana slots, in this order everywhere below. */
const KINDS = ["weapons", "passives", "arcanas"] as const;
type PerKind = readonly number[];

/** A route for one pair, reduced to the items that would take a free slot. */
interface Option {
  readonly route: Route;
  readonly items: readonly number[];
}

/** One goal: any of these options completes it. */
type Choices = readonly Option[];

interface Slots {
  readonly used: ReadonlySet<number>;
  /** Weapons carried, counted apart: `free` also shrinks with "at most N". */
  readonly weapons: number;
  readonly free: PerKind;
}

interface Pair {
  readonly character: string;
  readonly stage: string;
  readonly carried: number;
  readonly free: PerKind;
  readonly goals: readonly Choices[];
  readonly alone: readonly Option[];
}

/** Items as numbers, with the kind of slot each one takes. */
interface Items {
  readonly indexOf: ReadonlyMap<string, number>;
  readonly kinds: readonly number[];
}

const minuteOf = (routes: readonly Route[]) =>
  Math.max(0, ...routes.map(({ minute }) => minute ?? 0));

/** True when some order lets every route meet what it needs during the run. */
export const orderRoutes = (
  routes: readonly Route[],
  model: Model,
  hasDuring: (fact: string) => boolean
): readonly Route[] | null => {
  const earned = new Set<string>();
  const has = (id: string) => hasDuring(id) || earned.has(id);
  const ordered: Route[] = [];
  let waiting = routes.toSorted(
    (left, right) => (left.minute ?? 0) - (right.minute ?? 0)
  );
  while (waiting.length > 0) {
    const next = waiting.find(({ during }) => holds(during, has));
    if (next === undefined) {
      return null;
    }
    ordered.push(next);
    waiting = waiting.filter((route) => route !== next);
    const goal = model.goals.get(next.goal);
    if (goal?.usableInRun === true) {
      for (const id of goal.grants) {
        earned.add(id);
      }
    }
  }
  return ordered;
};

const makeOpens = (setup: Setup) => {
  const grantsOf = (goal: string) =>
    (setup.model.goals.get(goal)?.grants ?? []).filter((id) => !setup.has(id));
  const reachable = new Set(setup.routes.flatMap(({ goal }) => grantsOf(goal)));
  const candidates = [...setup.blocked].filter(([, conditions]) =>
    conditions.some((condition) =>
      holds(condition, (id) => reachable.has(id) || setup.has(id))
    )
  );
  const waitingFor = new Map<string, Set<string>>();
  for (const [goal, conditions] of candidates) {
    for (const id of conditions.flatMap((condition) =>
      openFacts(condition, setup.has)
    )) {
      if (reachable.has(id)) {
        waitingFor.set(id, (waitingFor.get(id) ?? new Set()).add(goal));
      }
    }
  }
  const touched = new Map<string, readonly string[]>();
  for (const { goal } of setup.routes) {
    touched.set(goal, [
      ...new Set(
        grantsOf(goal).flatMap((id) => [...(waitingFor.get(id) ?? [])])
      ),
    ]);
  }
  const cache = new Map<string, readonly string[]>();
  return {
    of: (goals: readonly string[]): readonly string[] => {
      const earned = new Set(
        goals.flatMap(grantsOf).filter((id) => waitingFor.has(id))
      );
      if (earned.size === 0) {
        return [];
      }
      const key = [...earned].toSorted().join("|");
      let opened = cache.get(key);
      if (opened === undefined) {
        const has = (id: string) => earned.has(id) || setup.has(id);
        opened = candidates
          .filter(([, conditions]) =>
            conditions.some((condition) => holds(condition, has))
          )
          .map(([goal]) => goal);
        cache.set(key, opened);
      }
      return opened.filter((goal) => !goals.includes(goal));
    },
    /** Blocked goals that wait for something this goal gives. */
    touchedBy: (goal: string) => touched.get(goal) ?? [],
  };
};

const take = (
  { items: needed, route }: Option,
  slots: Slots,
  { kinds }: Items
): Slots | null => {
  const fresh = needed.filter((item) => !slots.used.has(item));
  const [weaponsFree = 0, passivesFree = 0, arcanasFree = 0] = slots.free;
  // "At most N weapons" also binds everything taken afterwards.
  const free = [
    Math.min(weaponsFree, route.maxWeapons - slots.weapons),
    passivesFree,
    arcanasFree,
  ];
  for (const item of fresh) {
    const kind = kinds[item] ?? 0;
    free[kind] = (free[kind] ?? 0) - 1;
  }
  if (free.some((left) => left < 0)) {
    return null;
  }
  return {
    free,
    used: fresh.length === 0 ? slots.used : new Set([...slots.used, ...fresh]),
    weapons: slots.weapons + fresh.filter((item) => kinds[item] === 0).length,
  };
};

/** Arcanas are chosen before starting, so no random level-up affects them. */
const needsItems = ({ items: needed }: Option, { kinds }: Items) =>
  needed.some((item) => kinds[item] !== 2);

interface Bound {
  /** No completion of the branch is worth more. */
  readonly value: number;
  /** Goals that take no slot, with their worth and fastest time. */
  readonly free: readonly { readonly worth: number; readonly minute: number }[];
}

const ROUNDS = 12;
const STEP = 0.4;

/**
 * How each route spreads its worth over its items. Kept between calls: a spread
 * that was good for one branch is a good start for the next.
 */
type Spread = Map<Route, Map<number, number>>;

/** The `slots` most valuable items of each kind. */
const mostValuable = (
  byKind: ReadonlyMap<number, readonly number[]>,
  worths: Float64Array,
  free: PerKind
) => {
  const top = new Set<number>();
  let total = 0;
  for (const [kind, candidates] of byKind) {
    const chosen: number[] = [];
    for (const item of candidates) {
      const worth = worths[item] ?? 0;
      let place = chosen.length;
      while (place > 0 && (worths[chosen[place - 1] ?? 0] ?? 0) < worth) {
        place -= 1;
      }
      if (place < (free[kind] ?? 0)) {
        chosen.splice(place, 0, item);
        chosen.length = Math.min(chosen.length, free[kind] ?? 0);
      }
    }
    for (const item of chosen) {
      top.add(item);
      total += worths[item] ?? 0;
    }
  }
  return { top, total };
};

interface Shared {
  readonly needed: readonly number[];
  readonly charge: number[];
  readonly route: Route;
  readonly worth: number;
}

/** Charges each goal to its new items, as `spread` remembers them. */
const chargeGoals = (
  remaining: readonly Choices[],
  slots: Slots,
  { kinds }: Items,
  worthOf: (goal: string) => number,
  spread: Spread
) => {
  const free: Bound["free"][number][] = [];
  const shared: Shared[] = [];
  const worths = new Float64Array(kinds.length);
  const present = new Set<number>();
  const add = (item: number, worth: number) => {
    present.add(item);
    worths[item] = (worths[item] ?? 0) + worth;
  };
  for (const options of remaining) {
    const [option] = options;
    const worth = worthOf(option?.route.goal ?? "");
    const needs = options.map(({ items }) =>
      items.filter((item) => !slots.used.has(item))
    );
    const [only = []] = needs;
    if (needs.some((needed) => needed.length === 0)) {
      free.push({
        minute: Math.min(...options.map(({ route }) => route.minute ?? 0)),
        worth,
      });
    } else if (needs.length > 1 || only.length === 1 || option === undefined) {
      for (const item of new Set(needs.map(([first = 0]) => first))) {
        add(item, worth);
      }
    } else {
      const known = spread.get(option.route);
      const parts = only.map((item) => known?.get(item) ?? 0);
      const whole = parts.reduce((total, part) => total + part, 0);
      const charge = parts.map((part, index) => {
        const start = index === 0 ? worth : 0;
        return whole > 0 ? (part / whole) * worth : start;
      });
      for (const [index, item] of only.entries()) {
        add(item, charge[index] ?? 0);
      }
      shared.push({ charge, needed: only, route: option.route, worth });
    }
  }
  return {
    byKind: Map.groupBy(present, (item) => kinds[item] ?? 0),
    free,
    shared,
    worths,
  };
};

/** Moves worth from items that count to one that does not. */
const moveWorth = (
  { charge, needed }: Shared,
  worths: Float64Array,
  top: ReadonlySet<number>,
  step: number
) => {
  const outside = needed.findIndex((item) => !top.has(item));
  const target = needed[outside];
  let moved = false;
  if (target !== undefined) {
    for (const [index, item] of needed.entries()) {
      const amount = (charge[index] ?? 0) * step;
      if (top.has(item) && amount > 1e-6) {
        charge[index] = (charge[index] ?? 0) - amount;
        charge[outside] = (charge[outside] ?? 0) + amount;
        worths[item] = (worths[item] ?? 0) - amount;
        worths[target] = (worths[target] ?? 0) + amount;
        moved = true;
      }
    }
  }
  return moved;
};

/**
 * Optimistic worth of the goals left.
 *
 * Each goal spreads its worth over the new items it needs, and only the most
 * valuable items that fit in the free slots count. Any spread is a valid bound,
 * because a goal in the run has all its items in the run. So worth moves from
 * the items that count to those that do not until the bound drops below
 * `enough`.
 */
const boundOf = (
  remaining: readonly Choices[],
  slots: Slots,
  items: Items,
  worthOf: (goal: string) => number,
  enough: number,
  spread: Spread
): Bound => {
  const { byKind, free, shared, worths } = chargeGoals(
    remaining,
    slots,
    items,
    worthOf,
    spread
  );
  const base = free.reduce((total, { worth }) => total + worth, 0);
  let value = Number.POSITIVE_INFINITY;
  let step = STEP;
  for (let round = 0; round < ROUNDS; round += 1) {
    const { top, total } = mostValuable(byKind, worths, slots.free);
    // Worth is always whole, so the fraction can go.
    value = Math.min(value, Math.floor(base + total + 1e-6));
    if (value < enough) {
      break;
    }
    let moved = false;
    for (const goal of shared) {
      moved = moveWorth(goal, worths, top, step) || moved;
    }
    if (!moved) {
      break;
    }
    step *= 0.8;
  }
  for (const { charge, needed, route, worth } of shared) {
    const parts = spread.get(route) ?? new Map<number, number>();
    for (const [index, item] of needed.entries()) {
      parts.set(item, (charge[index] ?? 0) / worth);
    }
    spread.set(route, parts);
  }
  return { free, value };
};

const usableRoutes = (setup: Setup) => {
  const { held } = setup;
  return setup.routes.filter(
    ({ minute, modes }) =>
      (minute ?? 0) <= setup.maxMinute &&
      (setup.maxMinute === Number.POSITIVE_INFINITY || minute !== null) &&
      (held === undefined || modes.every((mode) => held.modes.includes(mode)))
  );
};

const indexItems = (routes: readonly Route[]): Items => {
  const indexOf = new Map<string, number>();
  const kinds: number[] = [];
  for (const route of routes) {
    for (const [kind, name] of KINDS.entries()) {
      for (const id of route[name]) {
        if (!indexOf.has(id)) {
          indexOf.set(id, kinds.length);
          kinds.push(kind);
        }
      }
    }
  }
  return { indexOf, kinds };
};

/** Characters that change nothing for these goals count as the same one. */
const distinctCharacters = (setup: Setup, routes: readonly Route[]) => {
  const { banned, held, model } = setup;
  const wanted = new Set(routes.flatMap(({ weapons }) => weapons));
  const limited = routes.filter(
    ({ characters }) => characters.size < model.characters.size
  );
  const distinct = new Map<string, string>();
  const hasBuild = (id: string) =>
    Number((model.characters.get(id)?.builds.length ?? 0) > 0);
  for (const id of setup.characters.toSorted(
    (left, right) => hasBuild(right) - hasBuild(left)
  )) {
    const weapons = model.characters.get(id)?.weapons ?? [];
    if (held !== undefined || !weapons.some((weapon) => banned.has(weapon))) {
      const key = [
        limited.map(({ characters }) => (characters.has(id) ? 1 : 0)).join(""),
        weapons.length,
        ...weapons.filter((weapon) => wanted.has(weapon)),
      ].join("|");
      if (!distinct.has(key)) {
        distinct.set(key, id);
      }
    }
  }
  return [...distinct.values()];
};

const distinctStages = (setup: Setup, routes: readonly Route[]) => {
  const passives = new Set(routes.flatMap((route) => route.passives));
  const limited = routes.filter(
    ({ stages }) => stages.size < setup.model.stages.size
  );
  const distinct = new Map<string, Stage>();
  for (const id of setup.stages) {
    const stage = setup.model.stages.get(id);
    if (stage !== undefined) {
      const key = [
        limited.map(({ stages }) => (stages.has(id) ? 1 : 0)).join(""),
        ...[...stage.floor].filter((item) => passives.has(item)).toSorted(),
      ].join("|");
      if (!distinct.has(key)) {
        distinct.set(key, stage);
      }
    }
  }
  return [...distinct.values()];
};

const makePairs = (
  setup: Setup,
  routes: readonly Route[],
  { indexOf }: Items
): readonly Pair[] => {
  const { banned, has, held, model } = setup;
  const stages = distinctStages(setup, routes);
  return distinctCharacters(setup, routes).flatMap((character) => {
    const carried = {
      arcanas: held?.arcanas ?? [],
      passives: held?.passives ?? [],
      weapons: held?.weapons ?? model.characters.get(character)?.weapons ?? [],
    };
    const options = routes
      .filter(({ characters }) => characters.has(character))
      .map((route) => ({
        missing: KINDS.flatMap((kind) =>
          route[kind].filter((id) => !carried[kind].includes(id))
        ),
        route,
      }))
      .filter(({ missing, route }) =>
        missing.every(
          (id) => (has(id) || !route.unlocked.has(id)) && !banned.has(id)
        )
      )
      .map(({ missing, route }) => ({
        missing,
        option: {
          items: missing.map((id) => indexOf.get(id) ?? 0),
          route,
        },
      }));
    const goals = [
      ...Map.groupBy(
        options.filter(({ option }) => !option.route.exclusive),
        ({ option }) => option.route.goal
      ).values(),
    ];
    const alone = options.filter(({ option }) => option.route.exclusive);
    return stages.map((stage): Pair => {
      const onFloor = (id: string) => stage.floor.has(id);
      const here = (list: typeof options): Choices =>
        list
          .filter(({ option }) => option.route.stages.has(stage.id))
          .map(({ missing, option }) =>
            missing.some(onFloor)
              ? {
                  ...option,
                  items: missing
                    .filter((id) => !onFloor(id))
                    .map((id) => indexOf.get(id) ?? 0),
                }
              : option
          );
      return {
        alone: here(alone),
        carried: carried.weapons.length,
        character,
        free: [
          Math.max(0, SLOTS.weapons - carried.weapons.length),
          Math.max(
            0,
            SLOTS.passives -
              carried.passives.filter((id) => !onFloor(id)).length
          ),
          // Arcanas are chosen before starting.
          held === undefined ? SLOTS.arcanas : 0,
        ],
        goals: goals.map(here).filter((choices) => choices.length > 0),
        stage: stage.id,
      };
    });
  });
};

export const search = (setup: Setup): Found | null => {
  const routes = usableRoutes(setup);
  const items = indexItems(routes);
  const opens = makeOpens(setup);
  // One number for the first two criteria: the second never outweighs the first.
  const perGoal = setup.priority === "count" ? setup.blocked.size + 1 : 1;
  const perOpen = setup.priority === "count" ? 1 : setup.routes.length + 1;
  const { budget } = setup;
  const spread: Spread = new Map();
  let best: Found | null = null;
  let bestValue = 0;
  let bestMinute = Number.POSITIVE_INFINITY;
  const fullWorth = new Map(
    routes.map(({ goal }) => [
      goal,
      perGoal + perOpen * opens.touchedBy(goal).length,
    ])
  );
  const worths = (option: Option | undefined) =>
    fullWorth.get(option?.route.goal ?? "") ?? 0;
  const beatsBest = (value: number, minute: number) =>
    value > bestValue || (value === bestValue && minute < bestMinute);

  const offer = (pair: Pair, chosen: readonly Route[]) => {
    if (chosen.length === 0) {
      return;
    }
    const opened = opens.of(chosen.map(({ goal }) => goal));
    const minute = minuteOf(chosen);
    const value = chosen.length * perGoal + opened.length * perOpen;
    if (!beatsBest(value, minute)) {
      return;
    }
    const ordered = orderRoutes(chosen, setup.model, setup.hasDuring);
    if (ordered !== null) {
      bestValue = value;
      bestMinute = minute;
      best = {
        character: pair.character,
        minute,
        opens: opened,
        routes: ordered,
        stage: pair.stage,
      };
    }
  };

  const canWin = (
    chosen: readonly Route[],
    remaining: readonly Choices[],
    slots: Slots
  ) => {
    if (remaining.length === 0) {
      return false;
    }
    const opened = new Set(opens.of(chosen.map(({ goal }) => goal)));
    const sure = chosen.length * perGoal + opened.size * perOpen;
    // A goal cannot open more than the blocked ones that wait for it.
    const worthOf = (goal: string) =>
      opened.size === 0
        ? (fullWorth.get(goal) ?? 0)
        : perGoal +
          perOpen *
            opens.touchedBy(goal).filter((blocked) => !opened.has(blocked))
              .length;
    const bound = boundOf(
      remaining,
      slots,
      items,
      worthOf,
      bestValue - sure,
      spread
    );
    const value = sure + bound.value;
    // Without one of these goals the branch would lose, so their time is due.
    const due = bound.free
      .filter(({ worth }) => value - worth < bestValue)
      .map(({ minute }) => minute);
    return beatsBest(value, Math.max(minuteOf(chosen), ...due));
  };

  const visit = (
    pair: Pair,
    before: readonly Route[],
    candidates: readonly Choices[],
    slots: Slots
  ): void => {
    if (budget.nodes <= 0) {
      budget.exhausted = true;
      return;
    }
    budget.nodes -= 1;
    const hasRandom = before.some(({ randomItems }) => randomItems);
    const possible = candidates.flatMap((options): readonly Choices[] => {
      const fitting = options.filter(
        (option) =>
          take(option, slots, items) !== null &&
          !(hasRandom && needsItems(option, items))
      );
      return fitting.length === 0 ? [] : [fitting];
    });
    const randomAhead = possible.some((options) =>
      options.some(({ route }) => route.randomItems)
    );
    const chosen = [...before];
    // Whatever costs no slot and restricts nothing is always worth taking.
    const remaining = possible.filter((options) => {
      const fastest = Math.min(
        ...options.map(({ route }) => route.minute ?? 0)
      );
      const free = options.find(
        (option) =>
          option.items.every((item) => slots.used.has(item)) &&
          option.route.maxWeapons >= SLOTS.weapons &&
          !option.route.randomItems &&
          !(randomAhead && needsItems(option, items)) &&
          (option.route.minute ?? 0) === fastest &&
          holds(option.route.during, setup.hasDuring)
      );
      if (free !== undefined) {
        chosen.push(free.route);
      }
      return free === undefined;
    });
    offer(pair, chosen);
    if (!canWin(chosen, remaining, slots)) {
      return;
    }
    const carriesItems = pair.goals.some((options) =>
      options.some(
        (option) => chosen.includes(option.route) && needsItems(option, items)
      )
    );
    // The goal worth most per new item first: it finds good runs early.
    const uses = new Map<number, number>();
    for (const options of remaining) {
      for (const item of new Set(options.flatMap((option) => option.items))) {
        uses.set(item, (uses.get(item) ?? 0) + 1);
      }
    }
    const appeal = (options: Choices) =>
      Math.max(
        ...options.map((option) => {
          const fresh = option.items.filter((item) => !slots.used.has(item));
          return (
            fresh.reduce((total, item) => total + (uses.get(item) ?? 0), 0) /
              Math.max(1, fresh.length) +
            (opens.touchedBy(option.route.goal).length + 1) / (fresh.length + 1)
          );
        })
      );
    let [pick] = remaining;
    let pickAppeal = Number.NEGATIVE_INFINITY;
    for (const options of remaining) {
      const value = appeal(options);
      if (value > pickAppeal) {
        pick = options;
        pickAppeal = value;
      }
    }
    if (pick === undefined) {
      return;
    }
    const rest = remaining.filter((options) => options !== pick);
    for (const option of pick) {
      const next = take(option, slots, items);
      if (next !== null && !(option.route.randomItems && carriesItems)) {
        visit(pair, [...chosen, option.route], rest, next);
      }
    }
    visit(pair, chosen, rest, slots);
  };

  // Pairs with more to do besides items go first: only the order depends on it.
  const pairs = makePairs(setup, routes, items)
    .map((pair) => ({
      appeal: pair.goals
        .filter((options) =>
          options.some((option) => option.items.length === 0)
        )
        .reduce((total, [option]) => total + worths(option), 0),
      pair,
    }))
    .toSorted((left, right) => right.appeal - left.appeal);
  for (const { pair } of pairs) {
    const slots: Slots = {
      free: pair.free,
      used: new Set(),
      weapons: pair.carried,
    };
    for (const option of pair.alone) {
      if (take(option, slots, items) !== null) {
        offer(pair, [option.route]);
      }
    }
    if (canWin([], pair.goals, slots)) {
      visit(pair, [], pair.goals, slots);
    }
  }
  return best;
};
