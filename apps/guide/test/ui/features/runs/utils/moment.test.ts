import { Array } from "effect";
import { describe, expect, it } from "vitest";

import * as Moment from "#ui/features/runs/utils/moment.ts";

const goal = (id: string, minute: number | null) => ({
  after: [],
  id,
  minute,
});
const moments = Moment.inRun({
  goals: [goal("a", null), goal("b", 10), goal("c", 10), goal("d", 25)],
});
const currentAfter = (achieved: readonly string[]) =>
  Array.map(
    Array.filter(moments, (moment) =>
      Moment.isCurrent(moment, { achieved, moments })
    ),
    Moment.titleOf
  );

describe("momentos de la run", () => {
  it("junta los objetivos del mismo minuto y aparta los que no lo tienen", () => {
    expect(Array.map(moments, Moment.titleOf)).toStrictEqual([
      "Any time",
      "Minute 10",
      "Minute 25",
    ]);
  });

  it("abre solo el primero con algo por hacer", () => {
    expect(currentAfter([])).toStrictEqual(["Any time"]);
    expect(currentAfter(["a", "b"])).toStrictEqual(["Minute 10"]);
    expect(currentAfter(["a", "b", "c", "d"])).toStrictEqual([]);
  });
});
