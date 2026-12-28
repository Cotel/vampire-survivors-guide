import { Schema } from "effect";
import { describe, expect, it } from "vitest";

import type { Catalog } from "#catalog";

import { coverageOf, makePlanner } from "../src/plan.ts";
import * as Planner from "../src/Planner.ts";
import {
  entity,
  goal,
  makeCatalog,
  makeRandom,
  makeRequest,
  needs,
} from "./fixture.ts";

const antonio = entity("character:antonio", {
  startingWeapons: ["weapon:whip"],
});
const forest = entity("stage:forest", { timeLimit: 30 });
const whip = entity("weapon:whip");
const heart = entity("passive:heart");
const world = [antonio, forest, whip, heart];

const planLate = (run: Catalog.RunSpec) =>
  makePlanner(makeCatalog(world, [goal("late", { run })]))(makeRequest());

const evolution = (
  result: string,
  base: string,
  catalyst: string
): Catalog.Recipe => ({
  bases: [{ item: base }],
  catalysts: [{ item: catalyst, maxed: false }],
  id: result,
  result,
  sources: [],
  type: "evolution",
});

const goalsOf = (plan: Planner.Plan) => plan.run?.goals.map(({ id }) => id);
const blockerOf = (plan: Planner.Plan, slug: string) =>
  plan.blockers.find((blocker) => blocker.goal === `achievement:${slug}`);

const planChain = (usableInRun: boolean) =>
  makePlanner(
    makeCatalog(world, [
      goal("second", { run: { during: needs("achievement:first") } }),
      goal("first", { run: { minMinute: 10 }, usableInRun }),
    ])
  )(makeRequest());

describe("elegir la run", () => {
  it("un logro y su desbloqueo son un solo objetivo con dos contadores", () => {
    const plan = makePlanner(
      makeCatalog(world, [
        goal("one", { facets: ["achievement", "unlock"], run: {} }),
      ])
    )(makeRequest());

    expect(goalsOf(plan)).toStrictEqual(["achievement:one"]);
    expect(plan.progress.unique).toStrictEqual({ done: 0, total: 1 });
    expect(plan.progress.unlock.total).toBe(1);
  });

  it("la suerte excepcional y lo acumulado salen como extra, sin contar", () => {
    const plan = makePlanner(
      makeCatalog(world, [
        goal("sure", { run: {} }),
        goal("rare", { luck: "exceptional", run: {} }),
        goal("kills", {
          run: { cumulative: { metric: "defeat", target: 100_000 } },
        }),
      ])
    )(makeRequest());

    expect(goalsOf(plan)).toStrictEqual(["achievement:sure"]);
    expect(plan.run?.extras).toStrictEqual([
      { id: "achievement:rare", reason: "luck" },
      { id: "achievement:kills", reason: "progress" },
    ]);
  });

  it("cuando no se puede completar nada, avanza lo acumulado", () => {
    const plan = makePlanner(
      makeCatalog(world, [
        goal("kills", {
          run: { cumulative: { metric: "defeat", target: 100_000 } },
        }),
      ])
    )(makeRequest());

    expect(plan.run?.kind).toBe("progress");
    expect(plan.run?.openEnded).toBeTruthy();
  });

  describe("con un acumulado de 100 000 y runs que suman 20 000", () => {
    const grind = goal("kills", {
      run: {
        cumulative: { metric: "defeat", perRun: 20_000, target: 100_000 },
      },
    });
    const planWith = (
      remaining: Planner.PlanRequest["remaining"],
      kills = grind
    ) =>
      makePlanner(makeCatalog(world, [goal("sure", { run: {} }), kills]))(
        makeRequest([], remaining === undefined ? {} : { remaining })
      );
    const both = ["achievement:sure", "achievement:kills"];

    it("cuenta si se sabe que lo que falta cabe en una run", () => {
      const plan = planWith({ "achievement:kills": 20_000 });

      expect(goalsOf(plan)?.toSorted()).toStrictEqual(both.toSorted());
      expect(plan.run?.extras).toStrictEqual([]);
      expect(plan.proven).toBeTruthy();
    });

    it.each([
      ["falta más de lo que da una run", { "achievement:kills": 20_001 }],
      ["no se sabe cuánto falta", undefined],
    ])("sigue como extra si %s", (_, remaining) => {
      const plan = planWith(remaining);

      expect(goalsOf(plan)).toStrictEqual(["achievement:sure"]);
      expect(plan.run?.extras).toStrictEqual([
        { id: "achievement:kills", reason: "progress" },
      ]);
    });

    it("sigue como extra si el catálogo no dice cuánto da una run", () => {
      const plan = planWith(
        { "achievement:kills": 1 },
        goal("kills", {
          run: { cumulative: { metric: "defeat", target: 100_000 } },
        })
      );

      expect(goalsOf(plan)).toStrictEqual(["achievement:sure"]);
    });

    it("no cuenta si además depende de una suerte excepcional", () => {
      const plan = planWith(
        { "achievement:kills": 1 },
        { ...grind, luck: "exceptional" }
      );

      expect(goalsOf(plan)).toStrictEqual(["achievement:sure"]);
    });
  });

  describe("con una ruta que tiene lagunas en el catálogo", () => {
    const unsure = goal("unsure", {
      run: {},
      verification: { gaps: ["?"], status: "partial" },
    });
    const kills = goal("kills", {
      run: { cumulative: { metric: "defeat", target: 100_000 } },
    });

    it("no la promete mientras haya otra segura", () => {
      const plan = makePlanner(
        makeCatalog(world, [goal("sure", { run: {} }), unsure])
      )(makeRequest());

      expect(goalsOf(plan)).toStrictEqual(["achievement:sure"]);
      expect(plan.run?.extras).toStrictEqual([
        { id: "achievement:unsure", reason: "partial" },
      ]);
    });

    it("la intenta antes que acumular cuando no queda nada seguro", () => {
      const plan = makePlanner(makeCatalog(world, [kills, unsure]))(
        makeRequest()
      );

      expect(plan.run?.kind).toBe("partial");
      expect(goalsOf(plan)).toStrictEqual(["achievement:unsure"]);
    });

    it("la conserva al adaptar una run que ya la buscaba", () => {
      const plan = makePlanner(makeCatalog(world, [unsure]))(
        makeRequest([], {
          inProgress: {
            achieved: [],
            arcanas: [],
            character: "character:antonio",
            impossible: [],
            minute: 5,
            modes: [],
            passives: [],
            planned: ["achievement:unsure"],
            stage: "stage:forest",
            weapons: ["weapon:whip"],
          },
        })
      );

      expect(goalsOf(plan)).toStrictEqual(["achievement:unsure"]);
      expect(plan.postponed).toStrictEqual([]);
    });
  });

  it("no pide tener ya lo que el propio objetivo entrega", () => {
    const mask = entity("passive:mask", { initial: false });
    const plan = makePlanner(
      makeCatalog(
        [...world, mask],
        [
          goal("find-mask", {
            grants: ["passive:mask"],
            run: { items: [{ item: "passive:mask", level: 1 }] },
          }),
          goal("use-mask", {
            run: { items: [{ item: "passive:mask", level: 5 }] },
          }),
        ]
      )
    )(makeRequest());

    expect(goalsOf(plan)).toStrictEqual(["achievement:find-mask"]);
    expect(plan.run?.opens).toStrictEqual(["achievement:use-mask"]);
  });

  it("acepta lo que nadie desbloquea, porque se encuentra jugando", () => {
    const bird = entity("weapon:bird", { initial: false });
    const plan = makePlanner(
      makeCatalog(
        [...world, bird],
        [goal("bird", { run: { items: [{ item: "weapon:bird", level: 1 }] } })]
      )
    )(makeRequest());

    expect(goalsOf(plan)).toStrictEqual(["achievement:bird"]);
  });

  it("pasa del límite de la fase solo si el objetivo consiste en eso", () => {
    expect(
      planLate({ minMinute: 31, stages: ["stage:forest"] }).run?.exitMinute
    ).toBe(31);
    expect(planLate({ minMinute: 31 }).run).toBeNull();
  });

  it("encadena objetivos solo si el primero sirve en la misma run", () => {
    expect(planChain(true).run?.goals).toStrictEqual([
      { after: [], id: "achievement:first", minute: 10 },
      { after: ["achievement:first"], id: "achievement:second", minute: null },
    ]);
    expect(goalsOf(planChain(false))).toStrictEqual(["achievement:first"]);
  });

  it("rellena los huecos con consejos y dice qué se pierde si falta una pieza", () => {
    const plan = makePlanner(
      makeCatalog(
        [
          ...world,
          entity("weapon:evolved", { initial: false }),
          entity("weapon:wand"),
          entity("passive:clover"),
        ],
        [goal("evolve", { run: { evolve: ["weapon:evolved"] } })],
        {
          ratings: [
            {
              item: "passive:clover",
              original: "A",
              score: 1,
              sources: [],
            },
            { item: "weapon:wand", original: "B", score: 0.5, sources: [] },
          ],
          recipes: [
            evolution("weapon:evolved", "weapon:whip", "passive:heart"),
          ],
        }
      )
    )(makeRequest());

    expect(plan.run?.weapons.map(({ id, role }) => [id, role])).toStrictEqual([
      ["weapon:whip", "starting"],
      ["weapon:wand", "advice"],
    ]);
    expect(plan.run?.passives[0]).toStrictEqual({
      fromFloor: false,
      goals: ["achievement:evolve"],
      id: "passive:heart",
      ifMissing: {
        gains: [],
        loses: ["achievement:evolve"],
        use: ["passive:clover"],
      },
      role: "required",
    });
  });

  it("ofrece la run corta y la que abre más", () => {
    const plan = makePlanner(
      makeCatalog(
        [...world, entity("stage:library", { initial: false })],
        [
          goal("long-1", { run: { minMinute: 30, modes: ["hyper"] } }),
          goal("long-2", { run: { minMinute: 30 } }),
          goal("short", { run: { minMinute: 10 } }),
          goal("relic", {
            grants: ["stage:library"],
            run: { exclusive: true, minMinute: 15 },
          }),
          goal("library", { run: { stages: ["stage:library"] } }),
        ]
      )
    )(makeRequest());

    expect(plan.run?.goals).toHaveLength(3);
    expect(
      plan.alternatives.map(({ kind, run }) => [
        kind,
        run.goals.length,
        run.exitMinute,
        run.opens.length,
      ])
    ).toStrictEqual([
      ["shorter", 1, 15, 1],
      ["opens-more", 1, 15, 1],
    ]);
  });
});

describe("vetos y adaptación", () => {
  const catalog = makeCatalog(
    [...world, entity("character:imelda"), entity("weapon:wand")],
    [
      goal("whip", { run: { items: [{ item: "weapon:whip", level: 7 }] } }),
      goal("wand", { run: { items: [{ item: "weapon:wand", level: 7 }] } }),
      goal("antonio", { run: { characters: ["character:antonio"] } }),
    ]
  );

  it("un veto cambia la run y se explica como veto", () => {
    const plan = makePlanner(catalog)(
      makeRequest([], {
        vetoes: { characters: ["character:antonio"], items: [], stages: [] },
      })
    );

    expect(plan.run?.character).toBe("character:imelda");
    expect(goalsOf(plan)).toHaveLength(2);
    expect(blockerOf(plan, "antonio")?.reason).toBe("vetoed");
  });

  it("al adaptar conserva personaje, escenario y piezas, y aplaza el resto", () => {
    const plan = makePlanner(catalog)(
      makeRequest([], {
        inProgress: {
          achieved: ["achievement:antonio"],
          arcanas: [],
          character: "character:antonio",
          impossible: ["weapon:wand"],
          minute: 12,
          modes: [],
          passives: [],
          planned: [
            "achievement:whip",
            "achievement:wand",
            "achievement:antonio",
          ],
          stage: "stage:forest",
          weapons: ["weapon:whip"],
        },
      })
    );

    expect(plan.run?.character).toBe("character:antonio");
    expect(goalsOf(plan)).toStrictEqual(["achievement:whip"]);
    expect(plan.postponed).toStrictEqual(["achievement:wand"]);
    expect(plan.run?.exitMinute).toBe(12);
  });

  it("con todos los huecos llenos no propone otra arma", () => {
    const full = Array.from(
      { length: 6 },
      (_, index) => `weapon:full-${index}`
    );
    const plan = makePlanner(catalog)(
      makeRequest([], {
        inProgress: {
          achieved: [],
          arcanas: [],
          character: "character:antonio",
          impossible: [],
          minute: 5,
          modes: [],
          passives: [],
          planned: ["achievement:wand"],
          stage: "stage:forest",
          weapons: full,
        },
      })
    );

    expect(plan.postponed).toStrictEqual(["achievement:wand"]);
    expect(goalsOf(plan)).toStrictEqual(["achievement:antonio"]);
  });
});

describe("menú, preguntas y bloqueos", () => {
  const arca = entity("character:arca", { initial: false });
  const buying = makeCatalog(
    [...world, arca],
    [
      goal("reveal", { reveals: ["character:arca"], run: {} }),
      goal("buy", {
        grants: ["character:arca"],
        menu: { action: "buy-character", price: 500 },
        requires: needs("achievement:reveal"),
      }),
      goal("arca", { run: { characters: ["character:arca"] } }),
      goal("later", { requires: needs("achievement:arca"), run: {} }),
    ]
  );

  it("sin saber el oro, pide confirmar la compra", () => {
    const plan = makePlanner(buying)(makeRequest(["achievement:reveal"]));

    expect(plan.next).toBe("menu");
    expect(plan.menu).toStrictEqual([
      {
        confirmGold: true,
        goal: "achievement:buy",
        gold: 500,
        opens: ["achievement:arca"],
      },
    ]);
    expect(plan.afterMenu).toBe(1);
  });

  it("sin oro suficiente no propone la compra", () => {
    const plan = makePlanner(buying)(
      makeRequest(["achievement:reveal"], { gold: 499 })
    );

    expect(plan.menu).toStrictEqual([]);
    expect(blockerOf(plan, "buy")?.reason).toBe("later");
  });

  it("enlaza cada bloqueo con lo primero que se puede hacer hoy", () => {
    const plan = makePlanner(buying)(makeRequest());

    expect(blockerOf(plan, "later")).toStrictEqual({
      fact: "achievement:arca",
      first: "achievement:reveal",
      goal: "achievement:later",
      reason: "requirement",
    });
  });

  it("solo pregunta si no hay nada más, y respeta el «no lo sé»", () => {
    const catalog = makeCatalog(
      [...world, arca],
      [
        goal("arca", { run: { characters: ["character:arca"] } }),
        goal("easy", { run: {} }),
      ]
    );
    const plan = makePlanner(catalog);

    expect(plan(makeRequest()).question).toBeNull();
    expect(blockerOf(plan(makeRequest()), "arca")?.reason).toBe("profile");

    const stuck = plan(makeRequest(["achievement:easy"]));

    expect(stuck.next).toBe("question");
    expect(stuck.question).toStrictEqual({
      fact: "character:arca",
      unblocks: ["achievement:arca"],
    });

    const skipped = plan(
      makeRequest(["achievement:easy"], {
        skippedQuestions: ["character:arca"],
      })
    );

    expect(skipped.next).toBe("blocked");
  });

  it("un «no lo tengo» sin forma de conseguirlo es una laguna de la guía", () => {
    const denied = makePlanner(
      makeCatalog(
        [...world, arca],
        [goal("arca", { run: { characters: ["character:arca"] } })]
      )
    )(makeRequest([], { marks: { "character:arca": { status: "denied" } } }));

    expect(blockerOf(denied, "arca")?.reason).toBe("catalog");
  });

  describe("con un objetivo que necesita algo de otro DLC", () => {
    const catalog = makeCatalog(
      [...world, { ...entity("weapon:foreign"), pack: "moonspell" }],
      [
        goal("sure", { run: {} }),
        goal("cross", {
          requires: needs("weapon:foreign"),
          run: { items: [{ item: "weapon:foreign", level: 1 }] },
        }),
      ]
    );

    it("sin ese DLC lo cuenta como pendiente, lo explica y no certifica", () => {
      const plan = makePlanner(catalog)(makeRequest(["achievement:sure"]));

      expect(plan.next).toBe("blocked");
      expect(plan.progress.unique).toStrictEqual({ done: 1, total: 2 });
      expect(plan.progress.certified).toBeFalsy();
      expect(plan.blockers).toStrictEqual([
        { fact: "weapon:foreign", goal: "achievement:cross", reason: "dlc" },
      ]);
    });

    it("con ese DLC se puede hacer y certificar", () => {
      const plan = makePlanner(catalog)(
        makeRequest([], { dlcs: ["moonspell"] })
      );

      expect(goalsOf(plan)).toContain("achievement:cross");
      expect(plan.progress.certified).toBeTruthy();
    });
  });

  it("lo que exige varios DLC solo cuenta con todos activos", () => {
    const plan = makePlanner(
      makeCatalog(world, [
        goal("sure", { run: {} }),
        goal("cross", { alsoPacks: ["moonspell"], pack: "bloodmoon", run: {} }),
      ])
    );
    const totals = [
      [],
      ["bloodmoon"],
      ["moonspell"],
      ["bloodmoon", "moonspell"],
    ];

    expect(
      totals.map(
        (dlcs) => plan(makeRequest([], { dlcs })).progress.unique.total
      )
    ).toStrictEqual([1, 1, 1, 2]);
  });

  it.each([
    [true, false],
    [false, true],
    [undefined, true],
  ])(
    "una laguna con blocksCertification %s deja certificar: %s",
    (blocks, certified) => {
      const gap = { description: "?", id: "gap", scope: "test" };
      const catalog = makeCatalog(world, [goal("sure", { run: {} })], {
        gaps: [
          blocks === undefined ? gap : { ...gap, blocksCertification: blocks },
        ],
      });

      expect(makePlanner(catalog)(makeRequest()).progress.certified).toBe(
        certified
      );
    }
  );

  it.each([
    ["verified", 2],
    ["partial", null],
  ] as const)(
    "lo que abre un paso de menú %s promete después: %s",
    (status, afterMenu) => {
      const opened = { requires: needs("achievement:step"), run: {} };
      const plan = makePlanner(
        makeCatalog(world, [
          goal("step", {
            menu: { action: "other" },
            verification: { gaps: status === "partial" ? ["?"] : [], status },
          }),
          goal("one", opened),
          goal("two", opened),
        ])
      )(makeRequest());

      expect(plan.menu).toHaveLength(1);
      expect(plan.afterMenu).toBe(afterMenu);
    }
  );

  it("completar una fase con cada personaje avanza, pero no se promete", () => {
    const plan = makePlanner(
      makeCatalog(world, [
        goal("each", {
          run: { cumulative: { metric: "complete", target: 2 }, minMinute: 30 },
        }),
      ])
    )(makeRequest([], { remaining: { "achievement:each": 1 } }));

    expect(plan.run?.kind).toBe("progress");
  });

  it("no certifica si algo necesita un paso con lagunas, salvo ya hecho", () => {
    const catalog = makeCatalog(world, [
      goal("unsure", {
        run: {},
        verification: { gaps: ["?"], status: "partial" },
      }),
      goal("after", {
        requires: { _tag: "objective", id: "achievement:unsure" },
        run: {},
      }),
      goal("sure", { run: {} }),
    ]);
    const plan = makePlanner(catalog);

    expect(coverageOf(catalog, [])).toStrictEqual({
      attempt: ["achievement:unsure", "achievement:after"],
      blocked: [],
      verified: ["achievement:sure"],
    });
    expect(plan(makeRequest()).progress.certified).toBeFalsy();
    expect(
      plan(makeRequest(["achievement:unsure"])).progress.certified
    ).toBeTruthy();
  });

  it("lo que falta por verificar no se recomienda ni deja certificar", () => {
    const plan = makePlanner(
      makeCatalog(world, [
        goal("hole", {
          run: {},
          verification: { gaps: ["?"], status: "unverified" },
        }),
      ])
    )(makeRequest());

    expect(plan.run).toBeNull();
    expect(plan.next).toBe("blocked");
    expect(blockerOf(plan, "hole")?.reason).toBe("catalog");
    expect(plan.progress.certified).toBeFalsy();
  });

  it("los DLC que no están activos no cuentan", () => {
    const plan = makePlanner(
      makeCatalog(world, [
        goal("base", { run: {} }),
        goal("dlc", { pack: "moonspell", run: {} }),
      ])
    );

    expect(plan(makeRequest()).progress.unique.total).toBe(1);
    expect(
      plan(makeRequest([], { dlcs: ["moonspell"] })).progress.unique.total
    ).toBe(2);
  });
});

const list = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, index) => `${prefix}:${index}`);
const isLocked = (id: string, open: number) =>
  Number(id.slice(id.indexOf(":") + 1)) >= open;

/** A small game with unlock chains, purchases, evolutions and luck. */
const makeGame = (seed: number) => {
  const random = makeRandom(seed);
  const characters = list("character", 10);
  const stages = list("stage", 5);
  const weapons = list("weapon", 12);
  const passives = list("passive", 8);
  const evolved = weapons.map((_, index) => `weapon:evolved-${index}`);
  /** Each thing is unlocked by something with a lower number. */
  const chain = (ids: readonly string[], open: number, slug: string) =>
    ids.slice(open).map((id, index) => {
      const earlier = ids.slice(0, index + open);
      const run: Catalog.RunSpec =
        slug === "stage"
          ? { minMinute: 15, stages: random.some(earlier, 1) }
          : {
              characters: random.some(characters.slice(0, 2), 1),
              minMinute: 10,
            };
      return goal(`unlock-${slug}-${index}`, {
        facets: ["achievement", "unlock"],
        grants: slug === "character" ? [] : [id],
        reveals: slug === "character" ? [id] : [],
        run,
      });
    });
  const reveal = chain(characters, 2, "character");
  return makeCatalog(
    [
      ...characters.map((id, index) =>
        entity(id, {
          initial: !isLocked(id, 2),
          startingWeapons: [weapons[index % 6] ?? "weapon:0"],
        })
      ),
      ...stages.map((id) =>
        entity(id, {
          initial: !isLocked(id, 1),
          stageItems: random.some(passives, 2),
          timeLimit: 30,
        })
      ),
      ...weapons.map((id) => entity(id, { initial: !isLocked(id, 6) })),
      ...passives.map((id) => entity(id)),
      ...evolved.map((id) => entity(id, { initial: false })),
    ],
    [
      ...reveal,
      ...chain(stages, 1, "stage"),
      ...chain(weapons, 6, "weapon"),
      ...characters.slice(2).map((id, index) =>
        goal(`buy-${index}`, {
          facets: ["unlock"],
          grants: [id],
          menu: { action: "buy-character", price: 100 * index },
          requires: needs(reveal[index]?.id ?? ""),
        })
      ),
      ...characters.map((id, index) =>
        goal(`survive-${index}`, { run: { characters: [id], minMinute: 15 } })
      ),
      ...evolved.map((id, index) =>
        goal(`evolve-${index}`, {
          facets: ["collection"],
          run: { evolve: [id] },
        })
      ),
      goal("collector", {
        requires: { _tag: "count", atLeast: 12, of: "collection" },
        run: { exclusive: true },
      }),
      goal("lucky", { facets: ["secret"], luck: "exceptional", run: {} }),
      goal("grind", {
        run: { cumulative: { metric: "defeat", target: 100_000 } },
      }),
    ],
    {
      recipes: evolved.map((id, index) =>
        evolution(
          id,
          weapons[index] ?? "",
          passives[index % passives.length] ?? ""
        )
      ),
    }
  );
};

/** Follows the guide until it has nothing to say. `luck` = odds per goal. */
const play = (
  catalog: Catalog.Catalog,
  seed: number,
  luck: number,
  start: readonly string[] = []
) => {
  const random = makeRandom(seed);
  const planner = makePlanner(catalog);
  const done = new Set(start);
  const plans: Planner.Plan[] = [];
  for (let turn = 0; turn < 400; turn += 1) {
    const plan = planner(makeRequest([...done], { gold: 10_000 }));
    plans.push(plan);
    if (plan.next !== "run" && plan.next !== "menu") {
      return { done, plans };
    }
    const offered = [
      ...plan.menu.map(({ goal: id }) => id),
      ...(plan.next === "run" ? (plan.run?.goals ?? []) : []).map(
        ({ id }) => id
      ),
    ];
    for (const id of offered) {
      if (random.chance(luck)) {
        done.add(id);
      }
    }
  }
  return { done, plans };
};

describe("perfiles hasta el 100 %", () => {
  const seeds = Array.from({ length: 8 }, (_, seed) => seed);

  it.each(seeds)("desde cero, partida %i", (seed) => {
    const catalog = makeGame(seed);
    const { plans } = play(catalog, seed, 1);
    const last = plans.at(-1);

    expect(coverageOf(catalog, []).blocked).toStrictEqual([]);
    expect(last?.next).toBe("complete");
    expect(last?.progress.unique.done).toBe(catalog.objectives.length);
    expect(last?.progress.certified).toBeTruthy();
    // Never two turns that offer nothing new.
    expect(plans.length).toBeLessThan(catalog.objectives.length + 2);
  });

  it.each(seeds)("con partidas a medias, partida %i", (seed) => {
    const { plans } = play(makeGame(seed), seed + 100, 0.5);

    expect(plans.at(-1)?.next).toBe("complete");
  });

  it.each(seeds)("a mitad de progreso, partida %i", (seed) => {
    const catalog = makeGame(seed);
    const { done } = play(catalog, seed, 1);
    const half = [...done].slice(0, Math.floor(done.size / 2));

    expect(play(catalog, seed, 1, half).plans.at(-1)?.next).toBe("complete");
  });

  it("a un solo objetivo del 100 %, siempre dice cómo conseguirlo", () => {
    const catalog = makeGame(1);
    const planner = makePlanner(catalog);
    const ids = catalog.objectives.map(({ id }) => id);
    for (const missing of ids) {
      const plan = planner(
        makeRequest(
          ids.filter((id) => id !== missing),
          { gold: 10_000 }
        )
      );
      const offered = [
        ...(plan.run?.goals ?? []).map(({ id }) => id),
        ...plan.menu.map(({ goal: id }) => id),
      ];

      expect(offered).toStrictEqual([missing]);
    }
  });

  it("cada pendiente está en la run, en el menú o explicado", () => {
    const catalog = makeGame(2);
    for (const plan of play(catalog, 2, 1).plans) {
      const { unique } = plan.progress;
      const covered = new Set([
        ...(plan.run?.goals ?? []).map(({ id }) => id),
        ...plan.menu.map(({ goal: id }) => id),
        ...plan.blockers.map((blocker) => blocker.goal),
      ]);

      expect(covered.size).toBe(unique.total - unique.done);
    }
  });

  it("el plan cumple el contrato, se repite igual y cabe en la guía guardada", () => {
    const catalog = makeGame(3);
    const plan = makePlanner(catalog)(makeRequest());

    expect(Schema.decodeSync(Planner.Plan)(plan)).toStrictEqual(plan);
    expect(makePlanner(catalog)(makeRequest())).toStrictEqual(plan);
    expect(JSON.stringify(plan.run).length).toBeLessThan(64_000);
  });
});
