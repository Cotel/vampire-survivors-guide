import { Array, Option } from "effect";
import { describe, expect, it } from "vitest";

import { Ids } from "#api";
import type { Progress } from "#api";
import type { Planner } from "#planner/schema";
import * as Guide from "#ui/stores/guide.ts";
import * as Session from "#ui/stores/session.ts";

const { Message } = Session;
const runId = Ids.RunId.make("run-1");

const piece = (id: string, role: Planner.Piece["role"]): Planner.Piece => ({
  fromFloor: false,
  goals: [],
  id,
  role,
});

const run: Planner.Run = {
  arcanas: [],
  character: "character:antonio",
  exitMinute: 30,
  extras: [],
  goals: [
    { after: [], id: "achievement:arca", minute: 8 },
    { after: [], id: "collection:bloody-tear", minute: 10 },
  ],
  kind: "complete",
  modes: [],
  openEnded: false,
  opens: [],
  passives: [piece("passive:hollow-heart", "required")],
  stage: "stage:mad-forest",
  weapons: [
    piece("weapon:whip", "starting"),
    piece("weapon:fire-wand", "required"),
  ],
};

const count = { done: 0, total: 2 };
const plan: Planner.Plan = {
  afterMenu: null,
  alternatives: [],
  blockers: [],
  excluded: [],
  catalogVersion: "test",
  menu: [],
  next: "run",
  postponed: [],
  progress: {
    achievement: count,
    certified: true,
    collection: count,
    secret: count,
    unique: count,
    unlock: count,
  },
  proven: true,
  question: null,
  run,
};

const progress: Progress.Progress = {
  activeRun: null,
  marks: {},
  operations: [],
  revision: 1,
  setup: { dlcs: [], gameVersion: "1.14", platform: "steam" },
};

const play = (
  messages: readonly Session.Message[],
  from: Session.Session = Session.initial
) =>
  Array.reduce(
    messages,
    [from, []] as Session.Update,
    ([session, commands], message): Session.Update => {
      const [nextSession, nextCommands] = Session.update(session, message);

      return [nextSession, [...commands, ...nextCommands]];
    }
  );

const receive = (next: Progress.Progress, version = 1) =>
  Message.ReceivedProgress({ progress: next, version });

const received = receive(progress);
const started = Message.StartedRun({ run, runId });
const [playing] = play([
  received,
  Message.ReceivedPlan({ plan, requestId: 1 }),
  started,
  Message.SucceededStart({ runId, version: 1 }),
]);

const guideOf = (session: Session.Session) =>
  Option.getOrThrow(Session.activeRun(session)).guide;

describe("elegir la run", () => {
  it("ignora la respuesta de un cálculo que un veto dejó viejo", () => {
    const [session, commands] = play([
      received,
      Message.ToggledVeto({ id: "weapon:whip", kind: "items" }),
      Message.ReceivedPlan({ plan, requestId: 1 }),
    ]);

    expect(Option.isNone(session.maybePlan)).toBeTruthy();
    expect(commands.at(-1)).toMatchObject({
      request: { vetoes: { items: ["weapon:whip"] } },
      requestId: 2,
    });
  });

  it("conserva la última guía si falla el recálculo", () => {
    const [session] = play([
      received,
      Message.ReceivedPlan({ plan, requestId: 1 }),
      Message.ClearedVetoes(),
      Message.FailedPlan({ reason: "sin memoria", requestId: 2 }),
    ]);

    expect(session.maybePlan).toStrictEqual(Option.some(plan));
    expect(session.planning).toMatchObject({ _tag: "Failed" });
  });

  it("no recalcula si el perfil llega repetido", () => {
    const [, commands] = play([received, received]);

    expect(commands).toHaveLength(1);
  });

  it("no vuelve a preguntar lo que el jugador no sabe", () => {
    const [, commands] = play([
      received,
      Message.SkippedQuestion({ factId: "character:arca" }),
    ]);

    expect(commands.at(-1)).toMatchObject({
      request: { skippedQuestions: ["character:arca"] },
    });
  });
});

describe("jugar la run", () => {
  it("empezar dos veces crea una sola run", () => {
    const [, commands] = play([started], playing);

    expect(commands).toStrictEqual([]);
  });

  it("mantiene lo recién marcado aunque llegue antes un perfil atrasado", () => {
    const stale: Progress.Progress = {
      ...progress,
      activeRun: {
        guide: Guide.start(run),
        objectives: [],
        runId,
        startedAt: "",
      },
    };
    const [session] = play(
      [
        Message.ToggledPiece({ itemId: "passive:hollow-heart" }),
        receive(stale),
      ],
      playing
    );

    expect(guideOf(session).held).toContain("passive:hollow-heart");
  });

  it("adapta conservando personaje, piezas y objetivos ya hechos", () => {
    const [adapting, commands] = play(
      [
        Message.ToggledGoal({ goalId: "achievement:arca" }),
        Message.ReportedImpossible({ id: "passive:hollow-heart", minute: 9 }),
      ],
      playing
    );

    expect(commands.at(-1)).toMatchObject({
      request: {
        inProgress: {
          achieved: ["achievement:arca"],
          character: "character:antonio",
          impossible: ["passive:hollow-heart"],
          minute: 9,
          weapons: ["weapon:whip"],
        },
      },
    });

    const adaptedPlan: Planner.Plan = {
      ...plan,
      postponed: ["collection:bloody-tear"],
      run: {
        ...run,
        character: "character:otro",
        goals: [{ after: [], id: "achievement:level-20", minute: 15 }],
      },
    };
    const [session] = play(
      [
        Message.ReceivedPlan({
          plan: adaptedPlan,
          requestId: adapting.lastRequestId,
        }),
      ],
      adapting
    );

    expect(guideOf(session)).toMatchObject({
      achieved: ["achievement:arca"],
      postponed: ["collection:bloody-tear"],
      run: { character: "character:antonio" },
    });
    expect(Guide.goalIds(guideOf(session))).toStrictEqual([
      "achievement:arca",
      "achievement:level-20",
    ]);
  });

  it("si ya no cabe ningún objetivo, deja los hechos y aplaza el resto", () => {
    const [adapting] = play(
      [Message.ReportedImpossible({ id: "weapon:fire-wand", minute: 3 })],
      playing
    );
    const [session] = play(
      [
        Message.ReceivedPlan({
          plan: { ...plan, postponed: ["achievement:arca"], run: null },
          requestId: adapting.lastRequestId,
        }),
      ],
      adapting
    );

    expect(Guide.goalIds(guideOf(session))).toStrictEqual([]);
    expect(guideOf(session).postponed).toStrictEqual(["achievement:arca"]);
  });
});

const withGuide = (saved: Guide.Guide): Progress.Progress => ({
  ...progress,
  activeRun: { guide: saved, objectives: [], runId, startedAt: "" },
});

describe("lo que aún no tiene el servidor", () => {
  const goalId = "achievement:arca";
  const guide = Guide.start(run);
  const [ticked] = play([Message.ToggledGoal({ goalId })], playing);

  it("sigue pendiente aunque llegue un perfil sin ello", () => {
    const [session] = play([receive(withGuide(guide), 2)], ticked);

    expect(guideOf(session).achieved).toStrictEqual([goalId]);
    expect(Session.isSaving(session)).toBeTruthy();
  });

  it("se suma a lo que cambió otro dispositivo", () => {
    const elsewhere = { ...guide, held: ["passive:hollow-heart"] };
    const [session] = play([receive(withGuide(elsewhere), 2)], ticked);

    expect(guideOf(session)).toMatchObject({
      achieved: [goalId],
      held: ["passive:hollow-heart"],
    });
  });

  it("deja de estar pendiente cuando el servidor lo tiene", () => {
    const [session] = play(
      [
        Message.DelayedRunAction(),
        Message.SucceededEdit({
          editId: ticked.lastEditId,
          guide: guideOf(ticked),
          runId,
          version: 2,
        }),
      ],
      ticked
    );

    expect(Session.isSaving(session)).toBeFalsy();
    expect(session.isUnanswered).toBeFalsy();
    expect(guideOf(session).achieved).toStrictEqual([goalId]);
  });

  it("una guía antigua no sustituye a una nueva, llegue por donde llegue", () => {
    const newest = { ...guide, held: ["passive:hollow-heart"] };
    const [session] = play(
      [
        receive(withGuide(newest), 5),
        Message.SucceededEdit({
          editId: ticked.lastEditId,
          guide: guideOf(ticked),
          runId,
          version: 3,
        }),
        receive(withGuide(guide), 4),
      ],
      ticked
    );

    expect(guideOf(session)).toStrictEqual(newest);
  });

  it("la respuesta de un reenvío no revive una run cerrada", () => {
    const [session] = play(
      [
        receive({ ...progress, revision: 2 }, 5),
        Message.SucceededEdit({
          editId: ticked.lastEditId,
          guide: guideOf(ticked),
          runId,
          version: 3,
        }),
      ],
      ticked
    );

    expect(Option.isNone(Session.activeRun(session))).toBeTruthy();
  });

  it("si el servidor lo rechaza, se retira todo y se dice", () => {
    const [session] = play(
      [
        Message.ToggledPiece({ itemId: "passive:hollow-heart" }),
        Message.FailedRunAction({ action: "Save", reason: "closed", runId }),
      ],
      ticked
    );

    expect(guideOf(session)).toStrictEqual(guide);
    expect(Session.isSaving(session)).toBeFalsy();
    expect(session.maybeFailure).toStrictEqual(Option.some("closed"));
  });

  it("un objetivo hecho aquí vuelve a la run si otro dispositivo lo aplazó", () => {
    const postponed: Guide.Guide = {
      ...guide,
      postponed: [goalId],
      run: { ...run, goals: run.goals.slice(1) },
    };
    const [session] = play([receive(withGuide(postponed), 2)], ticked);

    expect(guideOf(session)).toMatchObject({
      achieved: [goalId],
      postponed: [],
    });
    expect(Guide.goalIds(guideOf(session))).toContain(goalId);
  });
});

describe("progreso con una run en curso", () => {
  const withRun: Progress.Progress = {
    ...progress,
    activeRun: {
      guide: Guide.start(run),
      objectives: [],
      runId,
      startedAt: "2026-12-26T12:00:00Z",
    },
  };

  it("se recalcula aunque la app se abra con la run ya empezada", () => {
    const [, commands] = play([receive(withRun)]);

    expect(commands).toMatchObject([{ _tag: "CalculatePlan" }]);
  });

  it("no pisa la adaptación, y se recalcula al terminarla", () => {
    const [adapting] = play(
      [Message.ReportedImpossible({ id: "weapon:fire-wand", minute: 3 })],
      playing
    );
    const [waiting, commands] = play(
      [receive({ ...withRun, revision: 2 })],
      adapting
    );

    expect(commands).toStrictEqual([]);

    const [, nextCommands] = play(
      [Message.ReceivedPlan({ plan, requestId: waiting.lastRequestId })],
      waiting
    );

    expect(nextCommands).toMatchObject([
      { _tag: "SaveEdit" },
      { _tag: "CalculatePlan", requestId: waiting.lastRequestId + 1 },
    ]);
  });
});

describe("avisar de que se está guardando", () => {
  const answered = Message.AnsweredQuestion({
    factId: "weapon:cross",
    owned: true,
  });

  it("dura hasta que el perfil trae la respuesta", () => {
    const [saving] = play([received, answered]);
    const [repeated] = play([received], saving);
    const [saved] = play([receive({ ...progress, revision: 2 })], saving);

    expect(saving.maybeAnswering).toStrictEqual(Option.some("weapon:cross"));
    expect(repeated.maybeAnswering).toStrictEqual(Option.some("weapon:cross"));
    expect(Option.isNone(saved.maybeAnswering)).toBeTruthy();
  });

  it("deja volver a intentarlo si falla", () => {
    const [failedAnswer] = play([
      received,
      answered,
      Message.FailedAnswer({ reason: "offline" }),
    ]);
    const [closing] = play(
      [Message.OpenedClosing(), Message.ConfirmedResult()],
      playing
    );
    const [failedClosing] = play(
      [Message.FailedRunAction({ action: "Finish", reason: "offline", runId })],
      closing
    );

    expect(Option.isNone(failedAnswer.maybeAnswering)).toBeTruthy();
    expect(closing.maybeEnding).toStrictEqual(Option.some("Finish"));
    expect(Option.isNone(failedClosing.maybeEnding)).toBeTruthy();
    expect(failedClosing.phase).toMatchObject({ _tag: "Closing" });
  });
});

describe("cerrar la run", () => {
  it("empieza sin marcar nada, aunque se marcara durante la partida", () => {
    const [session] = play(
      [
        Message.ToggledGoal({ goalId: "achievement:arca" }),
        Message.OpenedClosing(),
      ],
      playing
    );

    expect(session.phase).toMatchObject({ _tag: "Closing", achieved: [] });
  });

  it("guarda todos los objetivos y los hallazgos una sola vez", () => {
    const [, commands] = play(
      [
        Message.OpenedClosing(),
        Message.ConfirmedEveryGoal(),
        Message.AddedFinding({ entryId: "secret:x" }),
        Message.AddedFinding({ entryId: "secret:x" }),
        Message.ConfirmedResult(),
      ],
      playing
    );

    expect(commands).toStrictEqual([
      Session.Command.DetectAchievements(),
      Session.Command.FinishRun({
        achieved: ["achievement:arca", "collection:bloody-tear"],
        findings: ["secret:x"],
        runId,
      }),
    ]);
  });

  it("señala lo que detecta Steam sin darlo por confirmado", () => {
    const [session] = play(
      [
        Message.OpenedClosing(),
        Message.DetectedAchievements({ entryIds: ["achievement:arca"] }),
      ],
      playing
    );

    expect(session.phase).toMatchObject({
      achieved: [],
      detectedBySteam: ["achievement:arca"],
    });
  });

  it("si falla al guardar, conserva la run y lo marcado", () => {
    const [session] = play(
      [
        Message.OpenedClosing(),
        Message.ConfirmedEveryGoal(),
        Message.ConfirmedResult(),
        Message.FailedRunAction({
          action: "Finish",
          reason: "sin conexión",
          runId,
        }),
      ],
      playing
    );

    expect(session.phase).toMatchObject({ _tag: "Closing" });
    expect(Option.isSome(Session.activeRun(session))).toBeTruthy();
    expect(session.maybeFailure).toStrictEqual(Option.some("sin conexión"));
  });

  it("permite descartar una run guardada que no se puede leer", () => {
    const [, commands] = play([
      receive({
        ...progress,
        activeRun: {
          guide: { version: 0 },
          objectives: [],
          runId: Ids.RunId.make("vieja"),
          startedAt: "",
        },
      }),
      Message.DiscardedRun(),
    ]);

    expect(commands.at(-1)).toStrictEqual(
      Session.Command.DiscardRun({ runId: Ids.RunId.make("vieja") })
    );
  });

  it("al descartarla desaparece y se calcula la siguiente", () => {
    const [session, commands] = play(
      [Message.DiscardedRun(), Message.SucceededEnding({ runId, version: 2 })],
      playing
    );

    expect(Option.isNone(Session.activeRun(session))).toBeTruthy();
    expect(commands.at(-1)).toMatchObject({ _tag: "CalculatePlan" });
  });
});
