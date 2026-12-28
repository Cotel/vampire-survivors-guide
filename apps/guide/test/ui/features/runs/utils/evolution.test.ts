import { readFileSync } from "node:fs";

import { Array, Option, Schema } from "effect";
import { describe, expect, it } from "vitest";

import { Catalog } from "#catalog";
import type { Planner } from "#planner/schema";
import * as Evolution from "#ui/features/runs/utils/evolution.ts";

const catalog = Schema.decodeSync(Schema.fromJsonString(Catalog.Catalog))(
  readFileSync("data/catalog.json", "utf-8")
);

const pieces = (ids: readonly string[]): readonly Planner.Piece[] =>
  Array.map(ids, (id) => ({
    fromFloor: false,
    goals: [],
    id,
    role: "required",
  }));

const runWith = ({
  goal,
  passives,
  weapons,
}: {
  readonly goal: string;
  readonly passives: readonly string[];
  readonly weapons: readonly string[];
}): Planner.Run => ({
  arcanas: [],
  character: "character:antonio-belpaese",
  exitMinute: 30,
  extras: [],
  goals: [{ after: [], id: goal, minute: 10 }],
  kind: "complete",
  modes: [],
  openEnded: false,
  opens: [],
  passives: pieces(passives),
  stage: "stage:mad-forest",
  weapons: pieces(weapons),
});

const run = runWith({
  goal: "collection:weapon-bi-bracelet",
  passives: ["passive:hollow-heart"],
  weapons: ["weapon:whip", "weapon:axe", "weapon:bracelet"],
});
const evolutions = Evolution.inRun(catalog, { dlcs: [], run });
const find = (result: string) =>
  Option.getOrThrow(
    Array.findFirst(evolutions, ({ recipe }) => recipe.result === result)
  );

const packOf = (id: string) =>
  Array.findFirst(catalog.entities, (entity) => entity.id === id).pipe(
    Option.map(({ pack }) => pack),
    Option.getOrThrow
  );

describe("evoluciones de una run", () => {
  it("da los ingredientes de cada arma y dice cuál falta", () => {
    expect(find("weapon:bloody-tear")).toMatchObject({
      missing: [],
      recipe: {
        bases: [{ item: "weapon:whip" }],
        catalysts: [{ item: "passive:hollow-heart" }],
      },
    });
    expect(find("weapon:death-spiral").missing).toStrictEqual([
      "passive:candelabrador",
    ]);
  });

  it("pone primero la que pide un objetivo y al final las incompletas", () => {
    const order = Array.map(evolutions, ({ isGoal, missing }) => ({
      isGoal,
      isReady: Array.isReadonlyArrayEmpty(missing),
    }));

    expect(evolutions[0]?.recipe.result).toBe("weapon:bi-bracelet");
    expect(order[0]).toStrictEqual({ isGoal: true, isReady: true });
    expect(order.at(-1)).toStrictEqual({ isGoal: false, isReady: false });
  });

  it("sigue la cadena cuando un arma mejorada es la base de otra", () => {
    expect(find("weapon:tri-bracelet").missing).toStrictEqual([]);
  });

  it("no enseña evoluciones de un DLC que el jugador no tiene", () => {
    expect(
      Array.dedupe(Array.map(evolutions, ({ recipe }) => packOf(recipe.result)))
    ).toStrictEqual(["base"]);
  });
});
