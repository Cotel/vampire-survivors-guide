import { Array, Option, pipe } from "effect";

import type { Catalog } from "#contracts";

import { HAUNTS } from "../../curated/enemies.ts";
import type { Draft } from "./Draft.ts";
import { count } from "./Draft.ts";
import type { Lookup } from "./Entities.ts";
import { loose } from "./Names.ts";

/** Reads the English condition of a Steam achievement. */

export interface Vocabulary {
  readonly entities: readonly Catalog.Entity[];
  readonly lookup: Lookup;
  readonly recipes: readonly Catalog.Recipe[];
}

type Groups = Readonly<Record<string, string>>;

interface Rule {
  readonly pattern: RegExp;
  readonly read: (groups: Groups, words: Vocabulary) => Draft | undefined;
}

const integer = (text = ""): number => Number(text.replaceAll(/[.,\s]/gu, ""));

const character = (
  name: string,
  { entities, lookup }: Vocabulary
): Catalog.EntityId | undefined =>
  lookup(name, ["character"]) ??
  pipe(
    entities,
    Array.findFirst(
      (entity) =>
        entity.kind === "character" &&
        loose(entity.name).startsWith(loose(name))
    ),
    Option.map(({ id }) => id),
    Option.getOrUndefined
  );

/** `X`, `X or Y`, `either X or Y`. */
const characters = (
  text: string,
  words: Vocabulary
): readonly Catalog.EntityId[] | undefined => {
  const ids = pipe(
    text.replace(/^either /u, "").split(/ or /u),
    Array.map((name) => character(name, words))
  );
  const known = pipe(
    ids,
    Array.filter((id) => id !== undefined)
  );
  return known.length === ids.length ? known : undefined;
};

const stage = (name: string, { lookup }: Vocabulary) =>
  lookup(name.replace(/^the /iu, ""), ["stage"]) ??
  lookup(name.trim(), ["stage"]);

const inPlace = (
  place: string,
  words: Vocabulary
): Pick<Catalog.RunSpec, "modes" | "stages"> | undefined => {
  const isInverse = place.startsWith("Inverse ");
  const id = stage(place.replace(/^Inverse /u, ""), words);
  return id === undefined
    ? undefined
    : { stages: [id], ...(isInverse && { modes: ["inverse"] }) };
};

/** Where the condition happens: `with X`, `in Y` or nowhere in particular. */
const scoped = (
  run: Catalog.RunSpec,
  { place, who }: Groups,
  words: Vocabulary
): Draft | undefined => {
  if (who !== undefined && !who.startsWith("any ")) {
    const ids = characters(who, words);
    return ids === undefined ? undefined : { run: { ...run, characters: ids } };
  }
  if (place !== undefined) {
    const where = inPlace(place, words);
    return where === undefined ? undefined : { run: { ...run, ...where } };
  }
  return { run };
};

/** The result of evolving, following the chain when it asks for all of it. */
const evolved = (
  base: Catalog.EntityId,
  isFull: boolean,
  recipes: readonly Catalog.Recipe[]
): Catalog.EntityId | undefined => {
  const next = pipe(
    recipes,
    Array.findFirst(
      ({ bases, type }) =>
        type !== "gift" &&
        type !== "morph" &&
        bases[0]?.item === base &&
        bases.length === 1
    ),
    Option.map(({ result }) => result),
    Option.getOrUndefined
  );
  return next !== undefined && isFull
    ? (evolved(next, isFull, recipes) ?? next)
    : next;
};

const maxLevelOf = (id: Catalog.EntityId, { entities }: Vocabulary): number =>
  pipe(
    entities,
    Array.findFirst((entity) => entity.id === id),
    Option.flatMap(({ maxLevel }) => Option.fromUndefinedOr(maxLevel)),
    Option.getOrElse(() => 1)
  );

const evolving = (
  name: string,
  isFull: boolean,
  words: Vocabulary
): Draft | undefined => {
  const base = words.lookup(name, ["weapon"]);
  const result =
    base === undefined ? undefined : evolved(base, isFull, words.recipes);
  if (result === undefined) {
    return undefined;
  }
  const level = maxLevelOf(result, words);
  return {
    collects: result,
    run: {
      evolve: [result],
      ...(isFull && level > 1 && { items: [{ item: result, level }] }),
    },
  };
};

const uniting = (
  names: string,
  { lookup, recipes }: Vocabulary
): Draft | undefined => {
  const parts = pipe(
    names.split(/, and | and |, /u),
    Array.map((name) => lookup(name.replace(/^the /u, ""), ["weapon"]))
  );
  return pipe(
    recipes,
    Array.findFirst(
      ({ bases, type }) =>
        type === "union" &&
        bases.length === parts.length &&
        pipe(
          bases,
          Array.every(({ item }) => parts.includes(item))
        )
    ),
    Option.map(({ result }) => ({
      collects: result,
      run: { evolve: [result] },
    })),
    Option.getOrUndefined
  );
};

const defeating = (groups: Groups, words: Vocabulary): Draft | undefined => {
  const target = integer(groups.amount);
  const { subject = "enemies" } = groups;
  const isAny = subject === "enemies" || subject === "enemy";
  const haunt = HAUNTS[subject];
  const draft = scoped(
    {
      cumulative: {
        metric: "defeat",
        target,
        ...(!isAny && { subject }),
      },
      ...(haunt !== undefined && { stages: haunt.stages }),
    },
    groups,
    words
  );
  return draft === undefined
    ? undefined
    : {
        ...draft,
        steps: [
          ...(haunt === undefined ? [] : [haunt.step]),
          isAny
            ? "Derrota tantos enemigos como puedas: la cuenta se guarda entre partidas."
            : `${haunt === undefined ? "Busca a estos enemigos en el Bestiario para ver en qué fases salen. " : ""}La cuenta se guarda entre partidas.`,
        ],
      };
};

const RULES: readonly Rule[] = [
  {
    pattern:
      /^Reach (?:a )?[Ll]evel (?<amount>\d+)(?: with (?<who>.+?)| in (?<place>.+?))?$/u,
    read: (groups, words) =>
      scoped({ minLevel: integer(groups.amount) }, groups, words),
  },
  {
    pattern:
      /^Survive (?<amount>\d+) min(?:utes?)?(?: with (?<who>.+?)| in (?<place>.+?))$/u,
    read: (groups, words) =>
      scoped({ minMinute: integer(groups.amount) }, groups, words),
  },
  {
    pattern: /^Reach minute 31 in (?<place>.+)$/u,
    read: (groups, words) => {
      // The Reaper kills in one hit: the wiki only documents freezing it.
      const draft = scoped(
        {
          items: [
            { item: "weapon:clock-lancet", level: 7 },
            { item: "weapon:laurel", level: 7 },
          ],
          minMinute: 31,
        },
        groups,
        words
      );
      return draft === undefined
        ? undefined
        : {
            ...draft,
            steps: [
              "Minuto 30: aparece la Muerte y te mata de un golpe. Congélala con el reloj y guarda el escudo del laurel por si te alcanza. Aguanta un minuto; derrotarla también vale.",
            ],
            luck: "some",
            pages: ["The Reaper"],
          };
    },
  },
  {
    pattern: /^Get (?:the )?(?<name>.+?) [Tt]o [Ll]evel (?<amount>\d+)$/u,
    read: ({ amount: target, name = "" }, { lookup }) => {
      const item = lookup(name, ["weapon", "passive"]);
      return item === undefined
        ? undefined
        : {
            collects: item,
            run: { items: [{ item, level: integer(target) }] },
          };
    },
  },
  {
    pattern:
      /^(?<full>Fully evolve|Find and [Ff]ully evolve) (?:the )?(?<name>.+)$/u,
    read: ({ name = "" }, words) => evolving(name, true, words),
  },
  {
    pattern: /^(?:Evolve|Find and [Ee]volve) (?:the )?(?<name>.+)$/u,
    read: ({ name = "" }, words) => evolving(name, false, words),
  },
  {
    pattern: /^Unite (?<names>.+)$/u,
    read: ({ names = "" }, words) => uniting(names, words),
  },
  {
    pattern: /^Obtain the (?<name>.+)$/u,
    read: ({ name = "" }, { lookup, recipes }) => {
      const result = lookup(name, ["weapon"]);
      const isEvolved = pipe(
        recipes,
        Array.some((recipe) => recipe.result === result)
      );
      return result !== undefined && isEvolved
        ? { collects: result, run: { evolve: [result] } }
        : undefined;
    },
  },
  {
    pattern: /^Find and open the coffin in (?<place>.+)$/u,
    read: (groups, words) => {
      const draft = scoped({}, groups, words);
      return draft === undefined
        ? undefined
        : {
            ...draft,
            steps: [
              "Ve hasta el ataúd del mapa, derrota a los enemigos que lo guardan y ábrelo.",
            ],
          };
    },
  },
  {
    pattern: /^Defeat (?<amount>\d+) enemies in a single run with (?<who>.+)$/u,
    read: (groups, words) => {
      const draft = scoped(
        {
          cumulative: {
            metric: "defeat",
            oneRun: true,
            target: integer(groups.amount),
          },
          minMinute: 30,
        },
        groups,
        words
      );
      return draft === undefined
        ? undefined
        : {
            ...draft,
            steps: [
              "Todas las muertes cuentan solo en esta partida: monta cuanto antes una combinación que limpie la pantalla y mantén muchos enemigos vivos con maldición.",
            ],
          };
    },
  },
  {
    pattern: /^Defeat (?<amount>\d+) (?<subject>enemies) with (?<who>.+)$/u,
    read: defeating,
  },
  {
    pattern: /^Defeat (?:a total of )?(?<amount>\d+) (?<subject>[^?!]+)$/u,
    read: defeating,
  },
  {
    pattern: /^Find (?<amount>\d+) (?<name>.+)$/u,
    read: ({ amount: target, name = "" }, { lookup }) => {
      const goal = integer(target);
      const item = lookup(name.replace(/s$/u, ""), ["pickup"]);
      return item === undefined
        ? undefined
        : {
            collects: item,
            luck: "some",
            run: {
              cumulative: { metric: "find", subject: item, target: goal },
            },
            steps: [
              "Rompe fuentes de luz durante toda la partida: de ahí salen estos objetos. La cuenta se guarda entre partidas.",
            ],
          };
    },
  },
  {
    pattern:
      /^Inflict a total of (?<amount>\d+) damage with (?:the )?(?<name>.+)$/u,
    read: ({ amount: target, name = "" }, { lookup }) => {
      const item = lookup(name, ["weapon"]);
      return item === undefined
        ? undefined
        : {
            run: {
              cumulative: {
                metric: "damage",
                subject: item,
                target: integer(target),
              },
              items: [{ item, level: 1 }],
            },
            steps: ["El daño se suma entre partidas."],
          };
    },
  },
  {
    pattern: /^Fill (?<amount>\d+) entries in the Collection$/u,
    read: ({ amount: target }) => ({
      menu: { action: "other" },
      needs: [count("collection", integer(target))],
      steps: [
        `Llega a ${integer(target)} objetos descubiertos en la Colección: se concede solo.`,
      ],
    }),
  },
];

export const readCondition = (
  text: string,
  words: Vocabulary
): Draft | undefined =>
  pipe(
    RULES,
    Array.map(({ pattern, read }) => {
      const match = pattern.exec(text.trim().replace(/[.\s]+$/u, ""));
      return match === null ? undefined : read({ ...match.groups }, words);
    }),
    Array.findFirst((draft) => draft !== undefined),
    Option.getOrUndefined
  );
