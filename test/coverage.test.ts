import { Array, Record, Schema } from "effect";
import { describe, expect, it } from "vitest";

import { Catalog } from "#contracts";
import type { Planner } from "#contracts";
import catalogJson from "#data/catalog.json" with { type: "json" };
import { coverageOf, makePlanner } from "#planner";

const catalog = Schema.decodeUnknownSync(Catalog.Catalog)(catalogJson);
const plan = makePlanner(catalog);

const DLCS = Array.filter(
  Array.map(catalog.packs, ({ id }) => id),
  (id) => id !== "base"
);
/** Every set of DLCs, from none to all. */
const everySet = Array.reduce(
  DLCS,
  [[]] as readonly (readonly Catalog.PackId[])[],
  (sets, dlc) => [...sets, ...Array.map(sets, (set) => [...set, dlc])]
);
const nameOf = (dlcs: readonly string[]) =>
  Array.match(dlcs, {
    onEmpty: () => "solo el juego base",
    onNonEmpty: Array.join(" + "),
  });

/** Its recipe mixes two DLCs, so it needs both. */
const CROSS = "collection:weapon-road-to-heaven";

const isOwned = (dlcs: readonly string[], pack: string) =>
  pack === "base" || dlcs.includes(pack);
const goalsOf = (dlcs: readonly string[]) =>
  Array.filter(catalog.objectives, ({ alsoPacks = [], pack }) =>
    Array.every([pack, ...alsoPacks], (id) => isOwned(dlcs, id))
  );

/** Everything these DLCs have is done, except `pending`. */
const allBut = (dlcs: readonly string[], pending: readonly string[]) =>
  Record.fromEntries(
    Array.map(
      Array.filter(
        [...goalsOf(dlcs), ...catalog.entities],
        ({ id, pack }) => isOwned(dlcs, pack) && !pending.includes(id)
      ),
      ({ id }) => [id, { status: "confirmed" }] as const
    )
  );
const planFor = (
  dlcs: readonly string[],
  marks: Planner.PlanRequest["marks"] = {}
) =>
  plan({
    dlcs,
    marks,
    skippedQuestions: [],
    vetoes: { characters: [], items: [], stages: [] },
  });

describe("dependencias entre DLC", () => {
  it("prueba las 256 combinaciones", () => {
    expect(everySet).toHaveLength(256);
  });

  it.each(Array.map(everySet, (dlcs) => [nameOf(dlcs), dlcs] as const))(
    "ningún objetivo queda bloqueado: %s",
    (_, dlcs) => {
      const { attempt, blocked, verified } = coverageOf(catalog, dlcs);

      expect(blocked).toStrictEqual([]);
      expect(attempt.length + verified.length).toBe(goalsOf(dlcs).length);
    }
  );

  it.each([
    [[], []],
    [["bloodmoon"], [{ goal: CROSS, missing: ["moonspell"] }]],
    [["moonspell"], [{ goal: CROSS, missing: ["bloodmoon"] }]],
    [["bloodmoon", "moonspell"], []],
  ] as const)(
    "Road to Heaven cuenta solo con sus dos DLC, y si falta uno lo dice: %j",
    (dlcs, excluded) => {
      const counts = dlcs.length === 2;
      const fresh = planFor(dlcs);
      const finished = planFor(dlcs, allBut(dlcs, []));
      const total = goalsOf(dlcs).length;

      expect(Array.map(goalsOf(dlcs), ({ id }) => id).includes(CROSS)).toBe(
        counts
      );
      expect(
        Array.map(fresh.blockers, ({ goal }) => goal).includes(CROSS)
      ).toBe(counts);
      expect(fresh.excluded).toStrictEqual(excluded);
      expect(fresh.progress.unique).toStrictEqual({ done: 0, total });
      expect(finished).toMatchObject({
        blockers: [],
        excluded,
        next: "complete",
        progress: { unique: { done: total, total } },
      });
    }
  );

  it("con Moonspell ese mismo objetivo tiene run", () => {
    const dlcs = ["bloodmoon", "moonspell"];
    const { run } = planFor(dlcs, allBut(dlcs, [CROSS]));

    expect(Array.map(run?.goals ?? [], ({ id }) => id)).toStrictEqual([CROSS]);
  });
});

describe("un perfil nuevo", () => {
  it.each(
    Array.map([[], ...Array.map(DLCS, (id) => [id]), DLCS], (dlcs) => [
      nameOf(dlcs),
      dlcs,
    ])
  )("no pierde de vista ningún pendiente: %s", (_, dlcs) => {
    const { blockers, menu, progress, run } = planFor(dlcs);
    const goals = goalsOf(dlcs);
    const explained = new Set([
      ...Array.map(blockers, ({ goal }) => goal),
      ...Array.map(menu, ({ goal }) => goal),
      ...Array.map(run?.goals ?? [], ({ id }) => id),
    ]);

    expect(explained).toStrictEqual(new Set(Array.map(goals, ({ id }) => id)));
    expect(progress.unique).toStrictEqual({ done: 0, total: goals.length });
  });

  const survivals = Array.filter(
    catalog.objectives,
    ({ run }) => (run?.minMinute ?? 0) === 31
  );

  it("hay objetivos de llegar al minuto 31", () => {
    expect(Array.isReadonlyArrayNonEmpty(survivals)).toBeTruthy();
  });

  it.each(Array.map(survivals, (goal) => [goal.id, goal] as const))(
    "%s se puede alcanzar, y solo se promete si está verificado",
    (id, { run, verification }) => {
      const alone = planFor([], allBut([], [id]));

      expect(coverageOf(catalog, []).blocked).not.toContain(id);
      expect(alone.run).toMatchObject({
        exitMinute: 31,
        goals: [{ id }],
        kind: verification.status === "verified" ? "complete" : "partial",
      });
      expect(run?.stages).toContain(alone.run?.stage);
    }
  );

  it("su primera run solo promete objetivos verificados", () => {
    const { run } = planFor([]);
    const { verified } = coverageOf(catalog, []);
    const goals = Array.map(run?.goals ?? [], ({ id }) => id);

    expect(run?.kind).toBe("complete");
    expect(Array.filter(goals, (id) => !verified.includes(id))).toStrictEqual(
      []
    );
  });

  it("no promete el minuto 31 sin la Lanceta temporal", () => {
    const { blockers, run } = planFor([]);
    const promised = Array.map(run?.goals ?? [], ({ id }) => id);

    for (const { id } of survivals) {
      expect(promised).not.toContain(id);
      expect(blockers).toContainEqual(
        expect.objectContaining({ goal: id, reason: "requirement" })
      );
    }
  });
});

describe("una fase completada con cada personaje", () => {
  const MARIA = "achievement:TP_Maria_unlock";
  const base = allBut(["castlevania"], [MARIA]);

  it("sin historial, Maria se queda en un paso y se pregunta por él", () => {
    const { next, question, run } = planFor(["castlevania"], base);

    expect(next).toBe("question");
    expect(run?.kind).toBe("progress");
    expect(Array.map(run?.goals ?? [], ({ id }) => id)).toStrictEqual([
      question?.fact,
    ]);
  });

  it.each([
    ["completed:shanoa", "character:juste-belmont"],
    ["completed:juste-belmont", "character:shanoa"],
  ])("con %s, la promete con %s", (step, character) => {
    const { next, run } = planFor(["castlevania"], {
      ...base,
      [step]: { status: "confirmed" },
    });

    expect(next).toBe("run");
    expect(run).toMatchObject({
      character,
      goals: [{ id: MARIA }],
      kind: "complete",
    });
  });
});

const isBlocking = (gap: Catalog.Gap) => gap.blocksCertification === true;

describe("certificar el 100 %", () => {
  const blocking = Array.filter(catalog.gaps, isBlocking);
  const notes = Array.filter(catalog.gaps, (gap) => !isBlocking(gap));
  const isCertified = (
    gaps: Catalog.Catalog["gaps"],
    dlcs: readonly string[],
    pending: readonly string[] = []
  ) =>
    makePlanner({ ...catalog, gaps })({
      dlcs,
      marks: allBut(dlcs, pending),
      skippedQuestions: [],
      vetoes: { characters: [], items: [], stages: [] },
    }).progress.certified;

  it("cada aviso del catálogo está clasificado a propósito", () => {
    expect(Array.map(blocking, ({ id }) => id)).toStrictEqual([
      "collection-total",
      "save-ids",
      "enemy-ids",
    ]);
    expect(Array.map(notes, ({ id }) => id)).toStrictEqual([
      "maxed-catalysts",
      "out-of-scope",
      "future-dlc",
      "bioness-date",
      "run-times",
      "defeats-in-a-run",
      "pickup-ids",
    ]);
  });

  it("las notas editoriales no lo impiden", () => {
    expect(isCertified(notes, [])).toBeTruthy();
    expect(isCertified(notes, DLCS)).toBeTruthy();
  });

  it.each(Array.map(blocking, (gap) => [gap.id, gap] as const))(
    "%s lo impide por sí sola, aunque esté todo hecho",
    (_, gap) => {
      expect(isCertified([...notes, gap], [])).toBeFalsy();
      expect(isCertified([...notes, gap], DLCS)).toBeFalsy();
    }
  );

  it("una ruta dudosa solo lo impide si es de un DLC activo", () => {
    const doubtful = "achievement:TP_Weapon_GLYPH_1";

    expect(isCertified(notes, ["castlevania"], [doubtful])).toBeFalsy();
    expect(isCertified(notes, ["castlevania"])).toBeTruthy();
    expect(isCertified(notes, ["moonspell"], [doubtful])).toBeTruthy();
  });
});
