import { describe, expect, it } from "vitest";

import type { Planner } from "#planner/schema";
import * as Reason from "#ui/features/runs/utils/reason.ts";

const runOf = (
  kind: Planner.Run["kind"],
  goals: number,
  opens: readonly string[] = []
): Planner.Run => ({
  arcanas: [],
  character: "character:antonio-belpaese",
  exitMinute: 15,
  extras: [],
  goals: Array.from({ length: goals }, (_, index) => ({
    after: [],
    id: `goal-${index}`,
    minute: null,
  })),
  kind,
  modes: [],
  openEnded: false,
  opens,
  passives: [],
  stage: "stage:mad-forest",
  weapons: [],
});

const linesOf = (
  run: Planner.Run,
  alternatives: readonly Planner.Alternative[] = []
) => Reason.linesOf({ afterMenu: null, alternatives, proven: true, run });

describe("por qué esta run", () => {
  it.each([
    ["complete", "1 goal in one run."],
    ["progress", "1 goal closer in one run."],
    ["luck", "1 goal to try in one run."],
    ["partial", "1 goal to try in one run."],
  ] as const)("una run %s dice solo lo que promete", (kind, text) => {
    expect(linesOf(runOf(kind, 1))).toStrictEqual([text]);
  });

  it("tampoco promete lo que abre ni lo que dan las alternativas", () => {
    expect(
      linesOf(runOf("luck", 2, ["one"]), [
        { kind: "shorter", run: runOf("progress", 3) },
        { kind: "opens-more", run: runOf("partial", 1) },
      ])
    ).toStrictEqual([
      "2 goals to try in one run.",
      "The shorter run brings 3 closer by minute 15.",
      "Another run tries 1, but unlocks more for later.",
      "It could put 1 more goal within reach.",
    ]);
  });
});
