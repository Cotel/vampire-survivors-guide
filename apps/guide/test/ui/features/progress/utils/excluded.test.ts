import { readFileSync } from "node:fs";

import { Array, Option, Schema } from "effect";
import { describe, expect, it } from "vitest";

import { Catalog } from "#contracts";
import * as Excluded from "#ui/features/progress/utils/excluded.ts";

const catalog = Schema.decodeSync(Schema.fromJsonString(Catalog.Catalog))(
  readFileSync("data/catalog.json", "utf-8")
);

describe("objetivos que no cuentan por falta de DLC", () => {
  it("dice qué DLC falta por su nombre", () => {
    expect(
      Excluded.textOf(catalog, {
        goal: "collection:weapon-road-to-heaven",
        missing: ["moonspell"],
      })
    ).toBe(
      "Road to Heaven doesn't count towards your total: it also needs Legacy of the Moonspell."
    );
  });

  it("los enumera cuando faltan varios", () => {
    expect(
      Excluded.textOf(catalog, {
        goal: "collection:weapon-road-to-heaven",
        missing: ["moonspell", "foscari"],
      })
    ).toContain("Legacy of the Moonspell and Tides of the Foscari");
  });

  it("no revela el nombre de un secreto", () => {
    const { id } = Option.getOrThrow(
      Array.findFirst(catalog.objectives, ({ spoiler }) => spoiler)
    );

    expect(
      Excluded.textOf(catalog, { goal: id, missing: ["foscari"] })
    ).toMatch(/^A secret doesn't count/u);
  });
});
