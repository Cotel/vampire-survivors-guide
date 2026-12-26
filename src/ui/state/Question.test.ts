import { readFileSync } from "node:fs";

import { Array, Option, Schema } from "effect";
import { describe, expect, it } from "vitest";

import { Catalog } from "#contracts";

import * as Question from "./Question.ts";
import * as Step from "./Step.ts";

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
      Option.some("Completa una fase con Shanoa (paso para «Maria Renard»)"),
      Option.some(
        "Completa una fase con Juste Belmont (paso para «Maria Renard»)"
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
      Option.some("¿Has completado ya alguna fase con Shanoa?"),
      Option.some("¿Tienes ya Cruz?"),
      Option.some("¿Has conseguido ya «Maria Renard»?"),
    ]);
  });

  it("no pregunta por algo que el catálogo no conoce", () => {
    expect(Option.isNone(Question.textOf(catalog, "weapon:gone"))).toBeTruthy();
  });
});
