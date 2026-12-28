import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { assert, describe, it } from "@effect/vitest";
import { Array, Order, Schema, String } from "effect";

import { Catalog } from "#contracts";

/** Everyday Spanish words that are neither English nor code. */
const SPANISH =
  /[¿¡ñáéíóú«»]|(?<![\p{L}\p{N}_.])(?:abre|al|algo|antes|aún|cada|como|con|cuando|cómo|del|derrota|desbloquea|desde|después|donde|ella|ellos|empieza|en|entrar|es|esta|este|está|guardar|hasta|hay|juega|juego|la|las|lo|logro|los|más|nivel|ningún|ninguna|objetivos?|oculto|otra|otro|para|partida|personaje|pero|por|porque|pregunta|puede|que|salir|secreto|sin|sobrevive|solo|su|tiene|tienes|todos|tu|un|una|vez|ya)(?![\p{L}\p{N}_])/iu;

const catalog = Schema.decodeSync(Schema.fromJsonString(Catalog.Catalog))(
  readFileSync("data/catalog.json", "utf-8")
);

/** Names of the game are what they are: `La Borra` is one of its weapons. */
const names = Array.sort(
  Array.dedupe(
    Array.map(
      [...catalog.entities, ...catalog.objectives, ...catalog.packs],
      ({ name }) => name
    )
  ),
  Order.mapInput(Order.flip(Order.Number), String.length)
);

const withoutNames = (text: string) => {
  let rest = text;
  for (const name of names) {
    rest = rest.replaceAll(name, "·");
  }

  return rest;
};

const inSpanish = (texts: readonly string[]) =>
  Array.dedupe(
    Array.filter(
      texts,
      (text) => SPANISH.test(text) && SPANISH.test(withoutNames(text))
    )
  );

/** What a source file can show: its code without comments or language codes. */
const linesOf = (file: string) =>
  Array.map(
    Array.filter(
      readFileSync(file, "utf-8")
        .replaceAll(/\/\*[\s\S]*?\*\//gu, "")
        .replaceAll('"en"', "")
        .split("\n"),
      (line) => !String.startsWith("//")(line.trim())
    ),
    (line) => `${file}: ${line.trim()}`
  );

const packages = Array.map(
  Array.filter(
    readdirSync("../../packages", { withFileTypes: true }),
    (entry) => entry.isDirectory()
  ),
  ({ name }) => `../../packages/${name}/src`
);

const sources = Array.flatMap(["src", ...packages], (folder) =>
  Array.map(
    Array.filter(
      readdirSync(folder, { encoding: "utf-8", recursive: true }),
      (file) => /\.tsx?$/u.test(file) && !/\.test\.tsx?$/u.test(file)
    ),
    (file) => path.join(folder, file)
  )
);

describe("everything the player reads is in English", () => {
  it("in the catalog", () => {
    const texts = [
      ...Array.flatMap(
        catalog.objectives,
        ({ run, steps, trigger, verification }) => [
          trigger,
          ...steps,
          ...verification.gaps,
          run?.cumulative?.subject ?? "",
        ]
      ),
      ...Array.map(catalog.recipes, ({ note }) => note ?? ""),
      ...Array.map(catalog.gaps, ({ description }) => description),
    ];

    assert.deepStrictEqual(inSpanish(texts), []);
  });

  it("in the screens, the errors and the recommendations", () => {
    const lines = Array.flatMap(sources, linesOf);

    assert.deepStrictEqual(inSpanish([...lines, ...linesOf("index.html")]), []);
  });
});
