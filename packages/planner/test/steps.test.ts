import { describe, expect, it } from "vitest";

import { makePlanner } from "../src/plan.ts";
import type * as Planner from "../src/Planner.ts";
import { entity, goal, makeCatalog, makeRequest, needs } from "./fixture.ts";

const MARIA = "achievement:maria";
const ANA = "completed:ana";
const EVA = "completed:eva";

const plan = makePlanner(
  makeCatalog(
    [
      entity("stage:forest"),
      entity("character:ana"),
      entity("character:eva"),
      entity("character:other"),
    ],
    [
      goal("maria", {
        requires: needs("character:ana", "character:eva"),
        run: {
          characters: ["character:ana", "character:eva"],
          cumulative: { metric: "complete", target: 2 },
          minMinute: 30,
        },
      }),
    ]
  )
);
type Marks = Planner.PlanRequest["marks"];
const yes = { status: "confirmed" } as const;
const no = { status: "denied" } as const;
const ask = (marks: Marks, fields: Partial<Planner.PlanRequest> = {}) =>
  plan(makeRequest([], { ...fields, marks }));
const idsOf = ({ run }: Planner.Plan) => run?.goals.map(({ id }) => id);

describe("un objetivo que pide una run con cada personaje", () => {
  it("sin historial pregunta por el paso de la run que propone", () => {
    const result = ask({});

    expect(result.next).toBe("question");
    expect(result.question).toStrictEqual({ fact: ANA, unblocks: [MARIA] });
    expect(result.run).toMatchObject({
      character: "character:ana",
      goals: [{ id: ANA }],
      kind: "progress",
    });
    expect(result.blockers).toStrictEqual([]);
  });

  it.each([
    [ANA, "character:eva"],
    [EVA, "character:ana"],
  ])("con %s hecho promete el objetivo con %s", (done, character) => {
    const result = ask({ [done]: yes });

    expect(result.next).toBe("run");
    expect(result.question).toBeNull();
    expect(result.run).toMatchObject({
      character,
      goals: [{ id: MARIA }],
      kind: "complete",
    });
  });

  it.each([
    [ANA, "character:ana"],
    [EVA, "character:eva"],
  ])("si %s no está hecho, va con %s sin preguntar", (step, character) => {
    const result = ask({ [step]: no });

    expect(result.next).toBe("run");
    expect(result.run).toMatchObject({
      character,
      goals: [{ id: step }],
      kind: "progress",
    });
  });

  it("con «no lo sé» no vuelve a preguntar y propone el paso", () => {
    const result = ask({}, { skippedQuestions: [ANA] });

    expect(result.next).toBe("run");
    expect(result.question).toBeNull();
    expect(idsOf(result)).toStrictEqual([ANA]);
  });

  it.each([
    ["Ana y luego Eva", {}],
    ["Eva y luego Ana", { [EVA]: no }],
  ] as const)(
    "%s: reintentar repite el paso y deshacer lo devuelve",
    (_, start) => {
      const first = ask(start);
      const [step = ""] = idsOf(first) ?? [];
      const afterFirst: Marks = { ...start, [step]: yes };
      const second = ask(afterFirst);

      // A run closed without the result leaves the marks as they were.
      expect(ask(start)).toStrictEqual(first);
      expect(idsOf(second)).toStrictEqual([MARIA]);
      // Undoing the second run, and then the first.
      expect(ask(afterFirst)).toStrictEqual(second);
      expect(ask(start)).toStrictEqual(first);
    }
  );

  it("con los dos pasos hechos el objetivo está hecho", () => {
    const { next, progress } = ask({ [ANA]: yes, [EVA]: yes });

    expect(next).toBe("complete");
    expect(progress.unique).toStrictEqual({ done: 1, total: 1 });
  });

  it("si el jugador dice que aun así le falta, no se queda sin salida", () => {
    const result = ask({ [ANA]: yes, [EVA]: yes, [MARIA]: no });

    expect(result.run?.kind).toBe("progress");
    expect(result.next).toBe("run");
  });

  it("los pasos no cuentan en el total", () => {
    expect(ask({ [ANA]: yes }).progress.unique).toStrictEqual({
      done: 0,
      total: 1,
    });
  });

  it("un veto al personaje que falta no propone repetir el otro", () => {
    const { run } = ask(
      { [ANA]: yes },
      { vetoes: { characters: ["character:eva"], items: [], stages: [] } }
    );

    expect(run).toBeNull();
  });

  it.each([
    [[], [ANA], []],
    [[ANA], [], []],
  ])(
    "al adaptar la run con %j hecho conserva el paso",
    (achieved, goals, postponed) => {
      const result = ask(
        {},
        {
          inProgress: {
            achieved,
            arcanas: [],
            character: "character:ana",
            impossible: [],
            minute: 5,
            modes: [],
            passives: [],
            planned: [ANA],
            stage: "stage:forest",
            weapons: [],
          },
        }
      );

      expect(idsOf(result)).toStrictEqual(goals);
      expect(result.postponed).toStrictEqual(postponed);
      expect(result.blockers).toStrictEqual([]);
    }
  );
});
