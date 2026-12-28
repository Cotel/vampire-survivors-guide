import { readFileSync } from "node:fs";

import { Array, Option, Schema } from "effect";
import { describe, expect, it } from "vitest";

import { Catalog } from "#contracts";
import * as Question from "#ui/features/runs/utils/question.ts";
import * as Step from "#ui/utils/step.ts";

const catalog = Schema.decodeSync(Schema.fromJsonString(Catalog.Catalog))(
  readFileSync("data/catalog.json", "utf-8")
);

describe("un paso con cada personaje", () => {
  it("dice qué completar y para qué sirve", () => {
    const texts = Array.map(
      ["completed:shanoa", "completed:juste-belmont"],
      (id) => Option.map(Step.find(catalog, id), Step.textOf)
    );

    expect(texts).toStrictEqual([
      Option.some("Complete a stage with Shanoa (step towards “Maria Renard”)"),
      Option.some(
        "Complete a stage with Juste Belmont (step towards “Maria Renard”)"
      ),
    ]);
  });

  it("no confunde con un paso a un personaje que nadie pide", () => {
    expect(
      Option.isNone(Step.find(catalog, "completed:antonio-belpaese"))
    ).toBeTruthy();
  });
});

describe("lo que se pregunta", () => {
  it("pregunta por la fase, por lo que tienes o por lo conseguido", () => {
    const texts = Array.map(
      ["completed:shanoa", "weapon:cross", "achievement:TP_Maria_unlock"],
      (fact) => Question.textOf(catalog, fact)
    );

    expect(texts).toStrictEqual([
      Option.some("Have you completed any stage with Shanoa?"),
      Option.some("Do you have Cross yet?"),
      Option.some("Have you already done “Maria Renard”?"),
    ]);
  });

  it("no pregunta por algo que el catálogo no conoce", () => {
    expect(Option.isNone(Question.textOf(catalog, "weapon:gone"))).toBeTruthy();
  });
});
