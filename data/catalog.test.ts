import { readFileSync } from "node:fs";

import { assert, describe, it } from "@effect/vitest";
import { Array, Match, pipe, Schema } from "effect";

import { Catalog } from "#contracts";

const catalog = Schema.decodeUnknownSync(Catalog.Catalog)(
  JSON.parse(readFileSync(new URL("catalog.json", import.meta.url), "utf-8"))
);
const { bindings, builds, entities, objectives, packs, ratings, recipes } =
  catalog;
const entityById = new Map(
  pipe(
    entities,
    Array.map((entity) => [entity.id, entity])
  )
);
const objectiveById = new Map(
  pipe(
    objectives,
    Array.map((objective) => [objective.id, objective])
  )
);

const duplicates = (ids: readonly string[]): readonly string[] =>
  pipe(
    ids,
    Array.filter((id, index) => ids.indexOf(id) !== index)
  );

const leaves = (
  requirement: Catalog.Requirement
): readonly Catalog.Requirement[] =>
  requirement._tag === "all" || requirement._tag === "any"
    ? pipe(requirement.of, Array.flatMap(leaves))
    : [requirement];

const NORMAL_HYPERS = pipe(
  [
    "mad-forest",
    "inlaid-library",
    "dairy-plant",
    "gallo-tower",
    "cappella-magna",
  ],
  Array.map((stage): Catalog.EntityId => `feature:hyper-${stage}`)
);

/** Cannot be met without a DLC that it does not declare. */
const isCrossPack = ({
  alsoPacks = [],
  pack,
  requires,
}: {
  readonly alsoPacks?: readonly Catalog.PackId[] | undefined;
  readonly pack: Catalog.PackId;
  readonly requires: Catalog.Requirement;
}): boolean => {
  const declared = new Set<Catalog.PackId>(["base", pack, ...alsoPacks]);
  const isForeign = (requirement: Catalog.Requirement): boolean =>
    Match.valueTags(requirement, {
      all: ({ of }) => pipe(of, Array.some(isForeign)),
      any: ({ of }) => pipe(of, Array.every(isForeign)),
      count: () => false,
      entity: ({ id }) => {
        const other = entityById.get(id)?.pack ?? pack;
        return !declared.has(other);
      },
      objective: () => false,
    });
  return isForeign(requires);
};

interface Profile {
  readonly collected: number;
  readonly done: ReadonlySet<string>;
  readonly usable: ReadonlySet<string>;
}

const isMet = (requirement: Catalog.Requirement, profile: Profile): boolean =>
  Match.valueTags(requirement, {
    all: ({ of }) =>
      pipe(
        of,
        Array.every((one) => isMet(one, profile))
      ),
    any: ({ of }) =>
      pipe(
        of,
        Array.some((one) => isMet(one, profile))
      ),
    count: ({ atLeast, of }) =>
      (of === "collection"
        ? profile.collected
        : pipe(
            NORMAL_HYPERS,
            Array.filter((id) => profile.usable.has(id))
          ).length) >= atLeast,
    entity: ({ id }) => profile.usable.has(id),
    objective: ({ id }) => profile.done.has(id),
  });

/** Plays every reachable route until nothing new opens. */
const complete = (owned: ReadonlySet<Catalog.PackId>) => {
  const usable = new Set<string>(
    pipe(
      entities,
      Array.filter(({ initial, pack }) => initial && owned.has(pack)),
      Array.map(({ id }) => id)
    )
  );
  const done = new Set<string>();
  let collected = 0;
  // An objective without a route has no requirements: it never blocks others.
  const routed = pipe(
    objectives,
    Array.filter(({ alsoPacks = [], pack }) =>
      pipe(
        [pack, ...alsoPacks],
        Array.every((id) => owned.has(id))
      )
    )
  );
  let isMoving = true;
  while (isMoving) {
    isMoving = false;
    for (const { facets, grants, id, requires } of routed) {
      if (!done.has(id) && isMet(requires, { collected, done, usable })) {
        done.add(id);
        isMoving = true;
        collected += facets.includes("collection") ? 1 : 0;
        for (const grant of grants) {
          usable.add(grant);
        }
      }
    }
  }
  return pipe(
    routed,
    Array.filter(({ id }) => !done.has(id)),
    Array.map(({ id }) => id)
  );
};

const ALL_PACKS = pipe(
  packs,
  Array.map(({ id }) => id)
);

describe("cobertura", () => {
  it("incluye los 501 logros de Steam, por contenido", () => {
    const perPack = Object.fromEntries(
      pipe(
        ALL_PACKS,
        Array.map((pack) => [
          pack,
          pipe(
            objectives,
            Array.filter(
              (objective) =>
                objective.pack === pack && objective.steamApiName !== undefined
            )
          ).length,
        ])
      )
    );
    assert.deepStrictEqual(perPack, {
      "ante-chamber": 11,
      base: 225,
      bloodmoon: 23,
      castlevania: 104,
      "emerald-diorama": 41,
      "emergency-meeting": 20,
      foscari: 22,
      moonspell: 25,
      "operation-guns": 30,
    });
  });

  it("cuenta una vez cada entrada de la Colección", () => {
    const entries = pipe(
      objectives,
      Array.filter(({ facets }) => facets.includes("collection"))
    );
    assert.strictEqual(entries.length, 529);
    assert.deepStrictEqual(
      duplicates(
        pipe(
          entries,
          Array.map(({ collects }) => collects ?? "")
        )
      ),
      []
    );
  });

  it("incluye los secretos del juego base y de los DLC", () => {
    const secrets = pipe(
      objectives,
      Array.filter(({ facets }) => facets.includes("secret"))
    );
    assert.strictEqual(
      pipe(
        secrets,
        Array.filter(({ pack }) => pack === "base")
      ).length,
      25
    );
    assert.strictEqual(secrets.length, 82);
  });

  it("tiene una compra por cada personaje que no viene de inicio", () => {
    const missing = pipe(
      entities,
      Array.filter(({ initial, kind }) => kind === "character" && !initial),
      Array.filter(
        ({ id }) =>
          !pipe(
            objectives,
            Array.some(
              ({ grants, menu }) => menu?.target === id && grants.includes(id)
            )
          )
      )
    );
    assert.deepStrictEqual(missing, []);
  });
});

describe("referencias", () => {
  it("no repite identificadores", () => {
    assert.deepStrictEqual(
      duplicates(
        pipe(
          entities,
          Array.map(({ id }) => id)
        )
      ),
      []
    );
    assert.deepStrictEqual(
      duplicates(
        pipe(
          objectives,
          Array.map(({ id }) => id)
        )
      ),
      []
    );
    assert.deepStrictEqual(
      duplicates(
        pipe(
          recipes,
          Array.map(({ id }) => id)
        )
      ),
      []
    );
  });

  it("solo nombra entidades, objetivos y fuentes que existen", () => {
    const named = [
      ...pipe(
        entities,
        Array.flatMap(({ stageItems = [], startingWeapons = [] }) => [
          ...stageItems,
          ...startingWeapons,
        ])
      ),
      ...pipe(
        recipes,
        Array.flatMap(({ bases, catalysts, result }) => [
          result,
          ...pipe(
            bases,
            Array.map(({ item }) => item)
          ),
          ...pipe(
            catalysts,
            Array.map(({ item }) => item)
          ),
        ])
      ),
      ...pipe(
        objectives,
        Array.flatMap(({ collects, grants, menu, requires, reveals, run }) => [
          ...grants,
          ...reveals,
          ...(collects === undefined ? [] : [collects]),
          ...(menu?.target === undefined ? [] : [menu.target]),
          ...(run?.characters ?? []),
          ...(run?.stages ?? []),
          ...(run?.arcanas ?? []),
          ...(run?.evolve ?? []),
          ...pipe(
            run?.items ?? [],
            Array.map(({ item }) => item)
          ),
          ...pipe(
            [
              ...leaves(requires),
              ...(run?.during === undefined ? [] : leaves(run.during)),
            ],
            Array.flatMap((leaf) =>
              leaf._tag === "entity" || leaf._tag === "objective"
                ? [leaf.id]
                : []
            )
          ),
        ])
      ),
      ...pipe(
        builds,
        Array.flatMap(({ arcanas, character, passives, weapons }) => [
          character,
          ...weapons,
          ...passives,
          ...arcanas,
        ])
      ),
      ...pipe(
        ratings,
        Array.map(({ item }) => item)
      ),
      ...pipe(
        bindings,
        Array.map(({ entryId }) => entryId)
      ),
    ];
    const known = new Set<string>([
      ...entityById.keys(),
      ...objectiveById.keys(),
    ]);
    assert.deepStrictEqual(
      pipe(
        named,
        Array.filter((id) => !known.has(id))
      ),
      []
    );
    const cited = new Set(
      pipe(
        catalog.sources,
        Array.map(({ id }) => id)
      )
    );
    assert.deepStrictEqual(
      pipe(
        [...entities, ...recipes, ...objectives],
        Array.flatMap(({ sources }) => sources),
        Array.filter((id) => !cited.has(id))
      ),
      []
    );
  });

  it("enlaza con los totales del guardado solo objetivos acumulados", () => {
    const linked = pipe(
      bindings,
      Array.filter(({ counts }) => counts !== undefined)
    );
    assert.strictEqual(linked.length, 17);
    assert.deepStrictEqual(
      pipe(
        linked,
        Array.filter(
          ({ entryId }) =>
            objectiveById.get(entryId)?.run?.cumulative === undefined
        )
      ),
      []
    );
  });

  it("solo pide evoluciones con receta", () => {
    const results = new Set(
      pipe(
        recipes,
        Array.map(({ result }) => result)
      )
    );
    assert.deepStrictEqual(
      pipe(
        objectives,
        Array.flatMap(({ run }) => run?.evolve ?? []),
        Array.filter((id) => !results.has(id))
      ),
      []
    );
  });
});

describe("rutas", () => {
  it("da una ruta o una acción de menú, o declara la laguna", () => {
    assert.deepStrictEqual(
      pipe(
        objectives,
        Array.filter(
          ({ menu, run, steps, verification }) =>
            !(
              (run !== undefined || menu !== undefined) &&
              Array.isReadonlyArrayNonEmpty(steps)
            ) && Array.isReadonlyArrayEmpty(verification.gaps)
        ),
        Array.map(({ id }) => id)
      ),
      []
    );
    assert.deepStrictEqual(
      pipe(
        objectives,
        Array.filter(
          ({ verification: { gaps, status } }) =>
            (status === "verified") !== Array.isReadonlyArrayEmpty(gaps)
        ),
        Array.map(({ id }) => id)
      ),
      []
    );
  });

  it("pide antes de la partida todo lo que elige", () => {
    const needed = pipe(
      objectives,
      Array.flatMap(({ id, requires, run }) => {
        const asked = new Set(
          pipe(
            leaves(requires),
            Array.flatMap((leaf) => (leaf._tag === "entity" ? [leaf.id] : []))
          )
        );
        return pipe(
          [run?.characters ?? [], run?.stages ?? []],
          Array.filter(
            (options) =>
              Array.isReadonlyArrayNonEmpty(options) &&
              !pipe(
                options,
                Array.some((option) => entityById.get(option)?.initial === true)
              ) &&
              !pipe(
                options,
                Array.every((option) => asked.has(option))
              )
          ),
          Array.map((options) => `${id}: ${pipe(options, Array.join(", "))}`)
        );
      })
    );
    assert.deepStrictEqual(needed, []);
  });

  it("dice dónde salen los enemigos que hay que derrotar en una partida", () => {
    assert.deepStrictEqual(
      pipe(
        objectives,
        Array.filter(
          ({ run }) =>
            run?.cumulative?.metric === "defeat" &&
            run.cumulative.subject !== undefined &&
            run.cumulative.oneRun === true &&
            Array.isReadonlyArrayEmpty(run.stages ?? [])
        ),
        Array.map(({ id }) => id)
      ),
      []
    );
  });

  it("deja cerrar cualquier objetivo cuando es el último que falta", () => {
    const everything = new Set(objectiveById.keys());
    const usableWithout = (skipped?: Catalog.ObjectiveId) =>
      new Set([
        ...pipe(
          entities,
          Array.filter(({ initial }) => initial),
          Array.map((entity) => entity.id)
        ),
        ...pipe(
          objectives,
          Array.filter(({ id }) => id !== skipped),
          Array.flatMap(({ grants }) => grants)
        ),
      ]);
    const allUsable = usableWithout();
    const entries = pipe(
      objectives,
      Array.filter(({ facets }) => facets.includes("collection"))
    ).length;
    const blocked = pipe(
      objectives,
      Array.filter(({ facets, grants, id, requires }) => {
        const names = pipe(
          leaves(requires),
          Array.flatMap((leaf) => (leaf._tag === "objective" ? [leaf.id] : []))
        );
        return (
          names.includes(id) ||
          !isMet(requires, {
            collected: entries - (facets.includes("collection") ? 1 : 0),
            done: everything,
            usable: Array.isReadonlyArrayEmpty(grants)
              ? allUsable
              : usableWithout(id),
          })
        );
      }),
      Array.map(({ id }) => id)
    );
    assert.deepStrictEqual(blocked, []);
  });

  it("solo cruza contenidos donde está declarado", () => {
    assert.deepStrictEqual(
      pipe(
        objectives,
        Array.filter((objective) => isCrossPack(objective)),
        Array.map(({ id }) => id)
      ),
      []
    );
  });

  it("solo declara otro contenido cuando hace falta", () => {
    assert.deepStrictEqual(
      pipe(
        objectives,
        Array.filter(({ alsoPacks }) => alsoPacks !== undefined),
        Array.map(({ id, pack, requires }) => [
          id,
          isCrossPack({ pack, requires }),
        ])
      ),
      [["collection:weapon-road-to-heaven", true]]
    );
  });

  it.each([
    ["solo el juego base", ["base"]],
    ...pipe(
      ALL_PACKS,
      Array.filter((pack) => pack !== "base"),
      Array.map((pack) => [`base y ${pack}`, ["base", pack]] as const)
    ),
    ["todo", ALL_PACKS],
  ] as readonly (readonly [string, readonly Catalog.PackId[]])[])(
    "llega a todas las rutas desde un perfil nuevo: %s",
    (_, owned) => {
      assert.deepStrictEqual(complete(new Set(owned)), []);
    }
  );
});

describe("Bioness", () => {
  it("lee las builds enteras", () => {
    assert.isAtLeast(builds.length, 240);
    assert.deepStrictEqual(
      Array.dedupe(
        pipe(
          builds,
          Array.flatMap(({ unresolved }) => unresolved)
        )
      ),
      ["Pumpkin Familiar", "Faerie Familiar"]
    );
  });

  it("valora cada cosa una vez, de 0 a 1", () => {
    assert.isAtLeast(ratings.length, 500);
    assert.deepStrictEqual(
      duplicates(
        pipe(
          ratings,
          Array.map(({ item }) => item)
        )
      ),
      []
    );
    assert.isTrue(
      pipe(
        ratings,
        Array.every(({ score }) => score >= 0 && score <= 1)
      )
    );
  });
});
