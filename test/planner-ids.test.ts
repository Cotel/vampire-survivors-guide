import { Array, Schema } from "effect";
import { describe, expect, it } from "vitest";

import { Catalog } from "#contracts";
import type { Planner } from "#contracts";
import catalogJson from "#data/catalog.json" with { type: "json" };
import { makePlanner } from "#planner";

const catalog = Schema.decodeUnknownSync(Catalog.Catalog)(catalogJson);
const plan = makePlanner(catalog);
const isStep = Schema.is(Catalog.StepId);

const DLCS = Array.filter(
  Array.map(catalog.packs, ({ id }) => id),
  (id) => id !== "base"
);
const MARIA = "achievement:TP_Maria_unlock";
const allButMaria = Object.fromEntries(
  Array.map(
    Array.filter(
      [...catalog.objectives, ...catalog.entities],
      ({ id }) => id !== MARIA
    ),
    ({ id }) => [id, { status: "confirmed" }] as const
  )
);
const request: Planner.PlanRequest = {
  dlcs: DLCS,
  marks: {},
  skippedQuestions: [],
  vetoes: { characters: [], items: [], stages: [] },
};

/** Fixed values of the contract, such as `opens-more`. */
const isLiteral = (text: string) => /^[a-z]+(?:-[a-z]+)*$/u.test(text);

/** Every string inside a value, however deep. */
const textsIn = (value: unknown): readonly string[] => {
  if (typeof value === "string") {
    return [value];
  }
  return typeof value === "object" && value !== null
    ? Array.flatMap(Object.values(value), textsIn)
    : [];
};

describe("the planner returns ids, never sentences", () => {
  const known = new Set<string>([
    catalog.catalogVersion,
    ...Array.map(
      [...catalog.objectives, ...catalog.entities, ...catalog.packs],
      ({ id }) => id
    ),
  ]);

  it.each([
    ["a new profile", request],
    ["only the base game", { ...request, dlcs: [] }],
    ["one DLC of the two a goal takes", { ...request, dlcs: ["bloodmoon"] }],
    ["a question", { ...request, marks: allButMaria }],
    [
      "a run being adapted",
      {
        ...request,
        inProgress: {
          achieved: [],
          arcanas: [],
          character: "character:antonio-belpaese",
          impossible: ["weapon:garlic"],
          minute: 5,
          modes: [],
          passives: [],
          planned: ["achievement:EvolveWhip", "achievement:EvolveGarlic"],
          stage: "stage:mad-forest",
          weapons: ["weapon:whip"],
        },
      },
    ],
  ] satisfies [string, Planner.PlanRequest][])("%s", (_, asked) => {
    const texts = textsIn(plan(asked));

    expect(texts).not.toStrictEqual([]);
    expect(
      Array.filter(
        texts,
        (text) => !(known.has(text) || isStep(text) || isLiteral(text))
      )
    ).toStrictEqual([]);
  });

  it("asks with the id of the step", () => {
    const { next, question } = plan({ ...request, marks: allButMaria });

    expect(next).toBe("question");
    expect(isStep(question?.fact)).toBeTruthy();
  });
});
