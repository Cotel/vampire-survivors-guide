import type { Catalog } from "#catalog";

import { SLOTS, makeModel } from "./Model.ts";
import type { Goal, ItemKind, Model, Route, Tier } from "./Model.ts";
import type * as Planner from "./Planner.ts";
import { any, holds, missingFor } from "./requirement.ts";
import type { Condition } from "./requirement.ts";
import { orderRoutes, search } from "./search.ts";
import type { Budget, Found, Setup } from "./search.ts";

type Has = (fact: string) => boolean;
type Request = Planner.PlanRequest;

/**
 * Search nodes for the main run. Counted instead of timed, so the same request
 * always gives the same plan. Alternatives and substitutes get a share each.
 */
const DEFAULT_NODES = 3000;
const ALTERNATIVE_SHARE = 1 / 3;
const SUBSTITUTE_SHARE = 1 / 15;
/** Arcanas the game lets you add along a run, after the first one. */
const ARCANA_ADVICE = 3;
const SHORTER = 2 / 3;

const TIERS = [
  ["reliable", "complete"],
  ["partial", "partial"],
  ["progress", "progress"],
  ["luck", "luck"],
] as const satisfies readonly (readonly [Tier, Planner.Run["kind"]])[];

const share = ({ limit }: Budget, part: number): Budget => {
  const nodes = Math.ceil(limit * part);
  return { exhausted: false, limit: nodes, nodes };
};

interface Profile {
  readonly has: Has;
  /** Neither confirmed, denied nor implied. */
  readonly unknown: Has;
  readonly pending: readonly Goal[];
  readonly banned: ReadonlySet<string>;
}

/** Confirmed facts plus everything they imply. An explicit "no" always wins. */
const factsWith = (
  model: Model,
  marks: Request["marks"],
  extra: readonly string[]
): ReadonlySet<string> => {
  const facts = new Set(model.initial);
  const confirmed = Object.entries(marks)
    .filter(([, { status }]) => status === "confirmed")
    .map(([id]) => id);
  for (const id of [...confirmed, ...extra]) {
    facts.add(id);
    for (const granted of model.goals.get(id)?.grants ?? []) {
      facts.add(granted);
    }
  }
  for (const { grants, steps } of model.goals.values()) {
    const done = steps?.characters.filter(({ fact }) => facts.has(fact)) ?? [];
    for (const { id } of done) {
      facts.add(id);
    }
    if (steps !== null && done.length >= steps.target) {
      for (const id of grants) {
        facts.add(id);
      }
    }
  }
  for (const [id, { status }] of Object.entries(marks)) {
    if (status === "denied" && !extra.includes(id)) {
      facts.delete(id);
    }
  }
  return facts;
};

/** What is left is known and one run is enough: this time it can be promised. */
const withRemaining = (goal: Goal, remaining: Request["remaining"]): Goal => {
  const left = remaining?.[goal.id];
  const perRun = goal.objective.run?.cumulative?.perRun;
  return left === undefined ||
    perRun === undefined ||
    left > perRun ||
    goal.steps !== null
    ? goal
    : {
        ...goal,
        routes: goal.routes.map((route) =>
          route.tier === "progress" ? { ...route, tier: "reliable" } : route
        ),
      };
};

/** Leaves only the characters still missing. With one step left it is sure. */
const withSteps = (
  goal: Goal,
  { banned, has, unknown }: Pick<Profile, "banned" | "has" | "unknown">
): Goal => {
  if (goal.steps === null) {
    return goal;
  }
  const { characters, target } = goal.steps;
  const missing = characters.filter(({ fact }) => !has(fact));
  const left = target - (characters.length - missing.length);
  if (left <= 0) {
    // All done, yet the player says the goal is not: any of them may be wrong.
    return goal;
  }
  // Someone known to be missing always moves it forward.
  const known = missing.filter(
    ({ fact, id }) => !unknown(fact) && !banned.has(id)
  );
  const next = new Set(
    (known.length > 0 ? known : missing).map(({ id }) => id)
  );
  return {
    ...goal,
    // The last one ends the goal, so it is no longer a step.
    steps: left === 1 ? null : goal.steps,
    routes: goal.routes.map((route) => ({
      ...route,
      characters: new Set([...route.characters].filter((id) => next.has(id))),
      tier: route.tier === "progress" && left === 1 ? "reliable" : route.tier,
    })),
  };
};

/** The step a run with this character does, when it does not end the goal. */
const stepIn = ({ steps }: Goal, character: string) =>
  steps?.characters.find(({ id }) => id === character)?.fact;

/** Steps are what a run lists, but goals are what the search works with. */
const goalsBehind = (
  model: Model,
  ids: readonly string[]
): readonly string[] => [
  ...ids,
  ...[...model.goals.values()]
    .filter(
      ({ steps }) =>
        steps !== null &&
        steps.characters.some(({ fact }) => ids.includes(fact))
    )
    .map(({ id }) => id),
];

const profileOf = (
  model: Model,
  request: Request,
  extra: readonly string[] = []
): Profile => {
  const facts = factsWith(model, request.marks, extra);
  const banned = new Set<string>([
    ...request.vetoes.characters,
    ...request.vetoes.stages,
    ...request.vetoes.items,
    ...goalsBehind(model, request.inProgress?.impossible ?? []),
  ]);
  const has: Has = (id) => facts.has(id);
  const unknown: Has = (id) => !(facts.has(id) || id in request.marks);
  return {
    banned,
    has,
    pending: [...model.goals.values()]
      .filter(({ id }) => !facts.has(id))
      .map((goal) =>
        withSteps(withRemaining(goal, request.remaining), {
          banned,
          has,
          unknown,
        })
      ),
    unknown,
  };
};

const conditionsOf = (goal: Goal): readonly Condition[] => [
  ...goal.routes.map(({ ready }) => ready),
  ...(goal.menu === null ? [] : [goal.menu]),
];

const canDo = (goal: Goal, has: Has) =>
  conditionsOf(goal).some((condition) => holds(condition, has));

const blockedGoals = ({ has, pending }: Profile) =>
  new Map(
    pending
      .filter((goal) => !canDo(goal, has))
      .map((goal) => [goal.id, conditionsOf(goal)])
  );

const setupFor = (
  model: Model,
  request: Request,
  profile: Profile,
  tier: Tier,
  budget: Budget
): Setup => {
  const { banned, has } = profile;
  const progress = request.inProgress;
  const free: Has = (id) => has(id) && !banned.has(id);
  const achieved = new Set(
    (progress?.achieved ?? []).flatMap((id) => {
      const goal = model.goals.get(id);
      return goal?.usableInRun === true ? goal.grants : [];
    })
  );
  const planned = new Set(goalsBehind(model, progress?.planned ?? []));
  const done = new Set(goalsBehind(model, progress?.achieved ?? []));
  const routes = profile.pending
    // On a tie the first goals win: keep what the player was already doing.
    .toSorted(
      (left, right) =>
        Number(planned.has(right.id)) - Number(planned.has(left.id))
    )
    .filter(({ id }) => !(banned.has(id) || done.has(id)))
    .flatMap((goal) => goal.routes)
    .filter(
      (route) =>
        // What the player already went for stays, promised or not.
        (route.tier === tier || planned.has(route.goal)) &&
        holds(route.needs, has) &&
        // A run under way was not played under an exclusive goal's rules.
        (progress === undefined || !route.exclusive || planned.has(route.goal))
    );
  return {
    banned,
    blocked: blockedGoals(profile),
    budget,
    characters:
      progress === undefined
        ? [...model.characters.keys()].filter(free)
        : [progress.character],
    has: free,
    hasDuring: (id) => has(id) || achieved.has(id),
    maxMinute: Number.POSITIVE_INFINITY,
    model,
    priority: "count",
    routes,
    stages:
      progress === undefined
        ? [...model.stages.keys()].filter(free)
        : [progress.stage],
    ...(progress === undefined ? {} : { held: progress }),
  };
};

const KINDS = [
  "weapons",
  "passives",
  "arcanas",
] as const satisfies readonly ItemKind[];

/** Suggestions for the slots the goals leave free. */
const adviceFor = (
  setup: Setup,
  found: Found,
  kind: ItemKind,
  taken: readonly string[]
): readonly string[] => {
  const { model } = setup;
  if (
    found.routes.some(({ randomItems }) => randomItems) ||
    (setup.held !== undefined && kind === "arcanas")
  ) {
    return [];
  }
  const floor = model.stages.get(found.stage)?.floor;
  const slots = {
    arcanas: ARCANA_ADVICE,
    passives: SLOTS.passives,
    weapons: Math.min(
      SLOTS.weapons,
      ...found.routes.map(({ maxWeapons }) => maxWeapons)
    ),
  }[kind];
  const used = taken.filter(
    (id) => !(kind === "passives" && floor?.has(id) === true)
  ).length;
  const builds = model.characters.get(found.character)?.builds ?? [];
  const candidates = new Set([
    ...builds.flatMap((build) => build[kind]),
    ...model.advice[kind],
  ]);
  return [...candidates]
    .filter(
      (id) => setup.has(id) && !setup.banned.has(id) && !taken.includes(id)
    )
    .slice(0, Math.max(0, slots - used));
};

const piecesOf = (
  setup: Setup,
  found: Found,
  kind: ItemKind
): readonly Planner.Piece[] => {
  const floor = setup.model.stages.get(found.stage)?.floor;
  const starting =
    kind === "weapons"
      ? (setup.model.characters.get(found.character)?.weapons ?? [])
      : [];
  const carried = setup.held?.[kind] ?? starting;
  const required = found.routes.flatMap((route) => route[kind]);
  const taken = [...new Set([...carried, ...required])];
  const piece = (id: string, role: Planner.Piece["role"]): Planner.Piece => ({
    fromFloor: floor?.has(id) === true,
    goals: found.routes
      .filter((route) => route[kind].includes(id))
      .map(({ goal }) => goal),
    id,
    role,
  });
  return [
    ...taken.map((id) => {
      if (!carried.includes(id)) {
        return piece(id, "required");
      }
      return piece(id, starting.includes(id) ? "starting" : "held");
    }),
    ...adviceFor(setup, found, kind, taken).map((id) => piece(id, "advice")),
  ];
};

/** What changes if one required item never shows up in this same run. */
const withoutItem = (
  setup: Setup,
  found: Found,
  pieces: Readonly<Record<ItemKind, readonly Planner.Piece[]>>,
  kind: ItemKind,
  missing: string
): Planner.Piece["ifMissing"] => {
  const carried = (name: ItemKind) =>
    pieces[name]
      .filter(({ id, role }) => role !== "advice" && id !== missing)
      .map(({ id }) => id);
  const current = found.routes.map(({ goal }) => goal);
  const next = search({
    ...setup,
    banned: new Set([...setup.banned, missing]),
    budget: share(setup.budget, SUBSTITUTE_SHARE),
    characters: [found.character],
    held: {
      arcanas: carried("arcanas"),
      modes: [...new Set(found.routes.flatMap(({ modes }) => modes))],
      passives: carried("passives"),
      weapons: carried("weapons"),
    },
    // The run stays as long as it was.
    routes: setup.routes.filter(
      ({ exclusive, minute }) => !exclusive && (minute ?? 0) <= found.minute
    ),
    stages: [found.stage],
  });
  const kept = next?.routes.map(({ goal }) => goal) ?? [];
  const known = new Set(KINDS.flatMap((name) => carried(name)));
  const use = [
    ...new Set(
      (next?.routes ?? []).flatMap((route) => [
        ...route.weapons,
        ...route.passives,
      ])
    ),
  ].filter((id) => !known.has(id));
  const filler = [
    ...pieces[kind].filter(({ role }) => role === "advice").map(({ id }) => id),
    ...setup.model.advice[kind],
  ].find((id) => setup.has(id) && id !== missing && !known.has(id));
  return {
    gains: kept.filter((goal) => !current.includes(goal)),
    loses: current.filter((goal) => !kept.includes(goal)),
    use: use.length === 0 && filler !== undefined ? [filler] : use,
  };
};

const extrasFor = (
  setup: Setup,
  profile: Profile,
  found: Found,
  modes: readonly string[],
  pieces: Readonly<Record<ItemKind, readonly Planner.Piece[]>>
): Planner.Run["extras"] => {
  const inRun = new Set(found.routes.map(({ goal }) => goal));
  const items = new Set(
    KINDS.flatMap((kind) => pieces[kind].map(({ id }) => id))
  );
  const fitsRun = (route: Route) =>
    route.tier !== "reliable" &&
    !route.exclusive &&
    route.characters.has(found.character) &&
    route.stages.has(found.stage) &&
    route.modes.every((mode) => modes.includes(mode)) &&
    [...route.weapons, ...route.passives, ...route.arcanas].every((id) =>
      items.has(id)
    ) &&
    pieces.weapons.length <= route.maxWeapons &&
    holds(route.needs, setup.has) &&
    holds(route.during, setup.hasDuring);
  return found.routes.some(({ exclusive }) => exclusive)
    ? []
    : profile.pending.flatMap((goal) => {
        const route = goal.routes.find(fitsRun);
        return route === undefined ||
          route.tier === "reliable" ||
          inRun.has(goal.id) ||
          profile.banned.has(goal.id)
          ? []
          : [{ id: goal.id, reason: route.tier }];
      });
};

/** Names the steps this run does instead of the goals it does not end. */
const withStepIds = (run: Planner.Run, profile: Profile): Planner.Run => {
  const steps = new Map(
    profile.pending.flatMap((goal) => {
      const step = stepIn(goal, run.character);
      return step === undefined ? [] : [[goal.id, step] as const];
    })
  );
  if (steps.size === 0) {
    return run;
  }
  const rename = (ids: readonly string[]) => [
    ...new Set(ids.map((id) => steps.get(id) ?? id)),
  ];
  const renameEach = <A extends { readonly id: string }>(
    list: readonly A[]
  ): readonly A[] => [
    ...new Map(
      list.map((entry) => {
        const id = steps.get(entry.id) ?? entry.id;
        return [id, { ...entry, id }];
      })
    ).values(),
  ];
  const renamePieces = (pieces: readonly Planner.Piece[]) =>
    pieces.map(({ ifMissing, ...piece }) => ({
      ...piece,
      goals: rename(piece.goals),
      ...(ifMissing === undefined
        ? {}
        : {
            ifMissing: {
              gains: rename(ifMissing.gains),
              loses: rename(ifMissing.loses),
              use: ifMissing.use,
            },
          }),
    }));
  return {
    ...run,
    arcanas: renamePieces(run.arcanas),
    extras: renameEach(run.extras),
    goals: renameEach(
      run.goals.map((goal) => ({ ...goal, after: rename(goal.after) }))
    ),
    passives: renamePieces(run.passives),
    weapons: renamePieces(run.weapons),
  };
};

const toRun = (
  setup: Setup,
  profile: Profile,
  found: Found,
  kind: Planner.Run["kind"]
): Planner.Run => {
  const ordered = orderRoutes(found.routes, setup.model, setup.hasDuring) ?? [];
  const pieces = {
    arcanas: piecesOf(setup, found, "arcanas"),
    passives: piecesOf(setup, found, "passives"),
    weapons: piecesOf(setup, found, "weapons"),
  };
  const withFallbacks = (name: ItemKind) =>
    pieces[name].map((piece): Planner.Piece => {
      // The starting arcana is chosen, not found.
      if (piece.role !== "required" || name === "arcanas") {
        return piece;
      }
      const ifMissing = withoutItem(setup, found, pieces, name, piece.id);
      return ifMissing === undefined ? piece : { ...piece, ifMissing };
    });
  const modes: readonly Catalog.Mode[] = [
    ...new Set([
      ...(setup.held?.modes ?? []),
      ...found.routes.flatMap((route) => route.modes),
    ]),
  ];
  /** Goals of the run that supply something this one needs during it. */
  const suppliers = (route: Route) =>
    ordered
      .slice(0, ordered.indexOf(route))
      .filter(({ goal }) => {
        const supplier = setup.model.goals.get(goal);
        const others = ordered.filter(
          (other) => other !== route && other.goal !== goal
        );
        const earned = new Set(
          others.flatMap(({ goal: id }) => {
            const other = setup.model.goals.get(id);
            return other?.usableInRun === true ? other.grants : [];
          })
        );
        return (
          supplier?.usableInRun === true &&
          !holds(route.during, (id) => setup.hasDuring(id) || earned.has(id))
        );
      })
      .map(({ goal }) => goal);
  const run: Planner.Run = {
    arcanas: withFallbacks("arcanas"),
    character: found.character,
    exitMinute: found.minute,
    extras: extrasFor(setup, profile, found, modes, pieces),
    goals: ordered.map((route) => ({
      after: suppliers(route),
      id: route.goal,
      minute: route.minute,
    })),
    kind,
    modes,
    openEnded:
      kind !== "complete" || ordered.some(({ minute }) => minute === null),
    opens: found.opens,
    passives: withFallbacks("passives"),
    stage: found.stage,
    weapons: withFallbacks("weapons"),
  };
  return withStepIds(run, profile);
};

const menuActions = (
  request: Request,
  profile: Profile
): readonly Planner.MenuAction[] => {
  const blocked = blockedGoals(profile);
  return profile.pending
    .filter(({ menu }) => menu !== null && holds(menu, profile.has))
    .flatMap((goal) => {
      const gold = goal.objective.menu?.price;
      if (
        gold !== undefined &&
        request.gold !== undefined &&
        request.gold < gold
      ) {
        return [];
      }
      const gained = new Set(goal.grants);
      const has: Has = (id) => profile.has(id) || gained.has(id);
      return [
        {
          confirmGold: gold !== undefined && request.gold === undefined,
          goal: goal.id,
          opens: [...blocked]
            .filter(([, conditions]) =>
              conditions.some((condition) => holds(condition, has))
            )
            .map(([id]) => id),
          ...(gold === undefined ? {} : { gold }),
        },
      ];
    })
    .toSorted(
      (left, right) =>
        right.opens.length - left.opens.length ||
        (left.gold ?? 0) - (right.gold ?? 0)
    );
};

const isVerified = ({ objective }: Goal) =>
  objective.verification.status === "verified";

/** How many goals away each fact is, and which goal gives it. */
const reachFrom = (
  model: Model,
  has: Has,
  counts: (goal: Goal) => boolean = () => true
) => {
  const level = new Map<string, number>();
  const giver = new Map<string, Goal>();
  const reached: Has = (id) => has(id) || level.has(id);
  let waiting = [...model.goals.values()].filter(
    (goal) => !has(goal.id) && counts(goal)
  );
  for (let depth = 1; ; depth += 1) {
    const ready = waiting.filter((goal) => canDo(goal, reached));
    if (ready.length === 0) {
      return { giver, level };
    }
    for (const goal of ready) {
      for (const id of goal.grants) {
        if (!reached(id)) {
          level.set(id, depth);
          giver.set(id, goal);
        }
      }
    }
    const done = new Set(ready);
    waiting = waiting.filter((goal) => !done.has(goal));
  }
};

/**
 * How far a new profile with these packs can get. `verified`: every step has
 * confirmed data. `attempt`: it, or something it needs, has a gap. `blocked`:
 * no sequence of runs and menu actions completes it.
 */
export const coverageOf = (
  catalog: Catalog.Catalog,
  dlcs: readonly string[]
): Readonly<Record<"verified" | "attempt" | "blocked", readonly string[]>> => {
  const model = makeModel(catalog, dlcs);
  const has: Has = (id) => model.initial.has(id);
  const sure = reachFrom(model, has, isVerified).level;
  const possible = reachFrom(model, has).level;
  const ids = [...model.goals.keys()];
  return {
    attempt: ids.filter((id) => possible.has(id) && !sure.has(id)),
    blocked: ids.filter((id) => !possible.has(id)),
    verified: ids.filter((id) => sure.has(id)),
  };
};

const blockersFor = (
  model: Model,
  profile: Profile,
  handled: ReadonlySet<string>
): readonly Planner.Blocker[] => {
  const { banned, has, pending, unknown } = profile;
  const { giver, level } = reachFrom(model, has);
  const costOf = (id: string) => level.get(id) ?? Number.POSITIVE_INFINITY;
  const allowed: Has = (id) => has(id) && !banned.has(id);
  /** Given by some goal, so not having it is a matter of that goal's route. */
  const granted = new Set(
    [...model.goals.values()].flatMap(({ grants }) => grants)
  );
  const missingOf = (goal: Goal) =>
    missingFor(any(conditionsOf(goal)), has, costOf);
  const firstStep = (id: string): string | undefined => {
    const goal = giver.get(id);
    if (goal === undefined) {
      return undefined;
    }
    if (canDo(goal, has)) {
      return goal.id;
    }
    // Every missing fact is closer than this one, so this ends.
    const [next] = missingOf(goal).facts;
    return next === undefined ? undefined : firstStep(next);
  };
  return pending
    .filter(({ id }) => !handled.has(id))
    .map((goal): Planner.Blocker => {
      if (goal.foreign !== null && !level.has(goal.id)) {
        return { fact: goal.foreign, goal: goal.id, reason: "dlc" };
      }
      if (conditionsOf(goal).length === 0) {
        return { goal: goal.id, reason: "catalog" };
      }
      if (canDo(goal, has)) {
        if (banned.has(goal.id) || !canDo(goal, allowed)) {
          return { goal: goal.id, reason: "vetoed" };
        }
        const onlyLuck =
          goal.menu === null &&
          goal.routes.every(
            ({ ready, tier }) => tier === "luck" || !holds(ready, has)
          );
        return { goal: goal.id, reason: onlyLuck ? "luck" : "later" };
      }
      const { cost, facts } = missingOf(goal);
      if (cost !== Number.POSITIVE_INFINITY) {
        const [needed] = facts;
        const first = needed === undefined ? undefined : firstStep(needed);
        return {
          goal: goal.id,
          reason: "requirement",
          ...(needed === undefined ? {} : { fact: needed }),
          ...(first === undefined ? {} : { first }),
        };
      }
      // Nothing in the catalog leads here: ask, or admit the hole.
      const stuck = facts.find((id) => !level.has(id));
      return {
        goal: goal.id,
        reason:
          stuck !== undefined && unknown(stuck) && !granted.has(stuck)
            ? "profile"
            : "catalog",
        ...(stuck === undefined ? {} : { fact: stuck }),
      };
    });
};

/** The one answer that would unblock the most, when nothing else is left. */
const questionFor = (
  profile: Profile,
  skipped: readonly string[]
): Planner.Plan["question"] => {
  const askable: Has = (id) => profile.unknown(id) && !skipped.includes(id);
  const unblocks = new Map<string, string[]>();
  let fewest = Number.POSITIVE_INFINITY;
  for (const goal of profile.pending) {
    const { cost, facts } = missingFor(
      any(conditionsOf(goal)),
      profile.has,
      (id) => (askable(id) ? 1 : Number.POSITIVE_INFINITY)
    );
    if (cost !== Number.POSITIVE_INFINITY && facts.length <= fewest) {
      if (facts.length < fewest) {
        fewest = facts.length;
        unblocks.clear();
      }
      for (const id of facts) {
        unblocks.set(id, [...(unblocks.get(id) ?? []), goal.id]);
      }
    }
  }
  const [first] = [...unblocks].toSorted(
    ([, left], [, right]) => right.length - left.length
  );
  return first === undefined ? null : { fact: first[0], unblocks: first[1] };
};

/** Before a run that may repeat a step: has the player done it already? */
const stepQuestion = (
  profile: Profile,
  run: Planner.Run,
  skipped: readonly string[]
): Planner.Plan["question"] => {
  const step = run.goals.find(
    ({ id }) =>
      profile.unknown(id) &&
      !skipped.includes(id) &&
      profile.pending.some((goal) => stepIn(goal, run.character) === id)
  );
  return step === undefined
    ? null
    : {
        fact: step.id,
        unblocks: profile.pending
          .filter((goal) => stepIn(goal, run.character) === step.id)
          .map(({ id }) => id),
      };
};

const progressOf = (
  model: Model,
  profile: Profile
): Planner.Plan["progress"] => {
  const goals = [...model.goals.values()];
  const { level } = reachFrom(model, profile.has, isVerified);
  const count = (list: readonly Goal[]) => ({
    done: list.filter(({ id }) => profile.has(id)).length,
    total: list.length,
  });
  const facet = (name: Catalog.Facet) =>
    count(goals.filter(({ objective }) => objective.facets.includes(name)));
  return {
    achievement: facet("achievement"),
    certified:
      !model.catalog.gaps.some((gap) => gap.blocksCertification === true) &&
      goals.every(({ id }) => profile.has(id) || level.has(id)),
    collection: facet("collection"),
    secret: facet("secret"),
    unique: count(goals),
    unlock: facet("unlock"),
  };
};

/**
 * When the search ran out before settling the ties, looks only at the number of
 * goals: that is what the plan promises, and it is much quicker to prove.
 */
const provesCount = (setup: Setup, found: Found | null) => {
  if (!setup.budget.exhausted) {
    return true;
  }
  const budget = share(setup.budget, 1);
  const most = search({ ...setup, blocked: new Map(), budget });
  return (
    !budget.exhausted &&
    (most?.routes.length ?? 0) <= (found?.routes.length ?? 0)
  );
};

const bestRun = (
  model: Model,
  request: Request,
  profile: Profile,
  budget: Budget
) => {
  for (const [tier, kind] of TIERS) {
    const setup = setupFor(model, request, profile, tier, budget);
    const found = search(setup);
    if (found !== null) {
      const opening = search({
        ...setup,
        budget: share(budget, ALTERNATIVE_SHARE),
        priority: "opens",
      });
      const opensMore =
        opening !== null && opening.opens.length > found.opens.length
          ? opening
          : null;
      // Only when the first search ran out: this one settled the tie better.
      return opensMore !== null &&
        opensMore.routes.length >= found.routes.length
        ? { found: opensMore, kind, opensMore: null, setup }
        : { found, kind, opensMore, setup };
    }
  }
  return null;
};

const alternativesFor = (
  profile: Profile,
  { found, kind, opensMore, setup }: NonNullable<ReturnType<typeof bestRun>>
): readonly Planner.Alternative[] => {
  if (kind !== "complete") {
    return [];
  }
  const shorter = search({
    ...setup,
    budget: share(setup.budget, ALTERNATIVE_SHARE),
    maxMinute: found.minute * SHORTER,
  });
  return [
    ...(shorter === null || found.minute === 0
      ? []
      : [
          {
            kind: "shorter" as const,
            run: toRun(setup, profile, shorter, kind),
          },
        ]),
    ...(opensMore === null
      ? []
      : [
          {
            kind: "opens-more" as const,
            run: toRun(setup, profile, opensMore, kind),
          },
        ]),
  ];
};

/** Nothing left to adapt: the player can finish the run as it is. */
const emptyRun = (
  progress: NonNullable<Request["inProgress"]>,
  setup: Setup,
  profile: Profile
): Planner.Run =>
  toRun(
    setup,
    profile,
    {
      character: progress.character,
      minute: progress.minute,
      opens: [],
      routes: [],
      stage: progress.stage,
    },
    "complete"
  );

const adapt = (
  model: Model,
  request: Request,
  progress: NonNullable<Request["inProgress"]>,
  profile: Profile,
  budget: Budget
): Planner.Plan => {
  const setup = setupFor(model, request, profile, "reliable", budget);
  const found = search(setup);
  const run =
    found === null
      ? emptyRun(progress, setup, profile)
      : toRun(
          setup,
          profile,
          { ...found, minute: Math.max(found.minute, progress.minute) },
          "complete"
        );
  const kept = new Set([
    ...run.goals.map(({ id }) => id),
    ...progress.achieved,
  ]);
  return {
    afterMenu: null,
    alternatives: [],
    blockers: blockersFor(
      model,
      profile,
      new Set(goalsBehind(model, [...kept]))
    ),
    catalogVersion: model.catalog.catalogVersion,
    excluded: model.excluded,
    menu: [],
    next: "run",
    postponed: progress.planned.filter((id) => !kept.has(id)),
    progress: progressOf(model, profile),
    proven: provesCount(setup, found),
    question: null,
    run,
  };
};

const nextOf = (
  profile: Profile,
  run: Planner.Run | null,
  menu: readonly Planner.MenuAction[],
  afterMenu: number | null,
  question: Planner.Plan["question"]
): Planner.Plan["next"] => {
  if (profile.pending.length === 0) {
    return "complete";
  }
  const paysOff = menu.some(
    ({ confirmGold, opens }) => !confirmGold && opens.length > 0
  );
  if (menu.length > 0 && (run === null || (afterMenu !== null && paysOff))) {
    return "menu";
  }
  if (question !== null) {
    return "question";
  }
  return run === null ? "blocked" : "run";
};

const planWith = (
  model: Model,
  request: Request,
  nodes: number
): Planner.Plan => {
  const profile = profileOf(model, request);
  const budget: Budget = { exhausted: false, limit: nodes, nodes };
  if (request.inProgress !== undefined) {
    return adapt(model, request, request.inProgress, profile, budget);
  }
  const best = bestRun(model, request, profile, budget);
  const run =
    best === null ? null : toRun(best.setup, profile, best.found, best.kind);
  const menu = menuActions(request, profile);

  // What comes after is a promise too: only confirmed actions back it.
  const useful = menu.filter(({ goal: id, opens }) => {
    const goal = model.goals.get(id);
    return opens.length > 0 && goal !== undefined && isVerified(goal);
  });
  const counted = run?.kind === "complete" ? run.goals.length : 0;
  let afterMenu: number | null = null;
  if (useful.length > 0) {
    const later = profileOf(
      model,
      request,
      useful.map(({ goal }) => goal)
    );
    const setup = setupFor(
      model,
      request,
      later,
      "reliable",
      share(budget, ALTERNATIVE_SHARE)
    );
    const reachable = search(setup)?.routes.length ?? 0;
    afterMenu = reachable > counted ? reachable : null;
  }
  let question: Planner.Plan["question"] = null;
  if (run !== null) {
    question = stepQuestion(profile, run, request.skippedQuestions);
  } else if (menu.length === 0) {
    question = questionFor(profile, request.skippedQuestions);
  }
  return {
    afterMenu,
    alternatives: best === null ? [] : alternativesFor(profile, best),
    blockers: blockersFor(
      model,
      profile,
      new Set([
        ...goalsBehind(model, run?.goals.map(({ id }) => id) ?? []),
        ...menu.map(({ goal }) => goal),
      ])
    ),
    catalogVersion: model.catalog.catalogVersion,
    excluded: model.excluded,
    menu,
    next: nextOf(profile, run, menu, afterMenu, question),
    postponed: [],
    progress: progressOf(model, profile),
    proven: best === null || provesCount(best.setup, best.found),
    question,
    run,
  };
};

/** Same catalog and request, same plan: no clock and no randomness inside. */
export const makePlanner = (
  catalog: Catalog.Catalog,
  { nodes = DEFAULT_NODES }: { readonly nodes?: number } = {}
) => {
  const models = new Map<string, Model>();
  return (request: Request): Planner.Plan => {
    const key = request.dlcs.toSorted().join("|");
    const model = models.get(key) ?? makeModel(catalog, request.dlcs);
    models.set(key, model);
    return planWith(model, request, nodes);
  };
};
