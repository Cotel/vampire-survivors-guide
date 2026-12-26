import { readFileSync } from "node:fs";

import { Array, Option, Schema } from "effect";
import { describe, expect, it } from "vitest";

import { Catalog } from "#contracts";

import * as Blocked from "./Blocked.ts";

const catalog = Schema.decodeSync(Schema.fromJsonString(Catalog.Catalog))(
  readFileSync("data/catalog.json", "utf-8")
);

describe("motivos de un objetivo bloqueado", () => {
  it("distingue el requisito, el dato del perfil y el DLC que falta", () => {
    const fact = "weapon:cross";

    expect(
      Array.map(["requirement", "profile", "dlc"] as const, (reason) =>
        Blocked.textOf(catalog, { fact, reason })
      )
    ).toStrictEqual([
      "Antes necesitas Cruz.",
      "No sabemos si ya tienes Cruz.",
      "Necesita Cruz, que es de un DLC que no tienes.",
    ]);
  });

  it("no enseña un identificador que el catálogo no conoce", () => {
    expect(
      Blocked.textOf(catalog, { fact: "weapon:gone", reason: "dlc" })
    ).toBe("Necesita algo de un DLC que no tienes.");
  });

  it("no revela el nombre de un secreto", () => {
    const { id } = Option.getOrThrow(
      Array.findFirst(catalog.objectives, ({ spoiler }) => spoiler)
    );

    expect(Blocked.textOf(catalog, { fact: id, reason: "requirement" })).toBe(
      "Antes tienes que conseguir otra cosa en el juego."
    );
  });
});
