import { Story } from "@alchemy.run/domain/Story";
import { assert, describe, it } from "@effect/vitest";
import { Array, Layer } from "effect";

import { Catalog } from "#catalog";

import { CurrentActor } from "../src/CurrentActor.context.ts";
import { Guide, GuideHandlers } from "../src/Guide.model.ts";
import { pendingImport } from "../src/import/Observation.ts";
import {
  AdaptRun,
  GuideChanged,
  RunAdapted,
} from "../src/profile/AdaptRun.command.ts";
import {
  ApplyImport,
  ImportApplied,
  StalePreview,
} from "../src/profile/ApplyImport.command.ts";
import {
  ConfigureProfile,
  ProfileConfigured,
} from "../src/profile/ConfigureProfile.command.ts";
import { DiscardRun, RunDiscarded } from "../src/profile/DiscardRun.command.ts";
import { FinishRun, RunFinished } from "../src/profile/FinishRun.command.ts";
import {
  EntriesMarked,
  MarkEntries,
} from "../src/profile/MarkEntries.command.ts";
import { NotOwner } from "../src/profile/NotOwner.rejection.ts";
import { MAX_OPERATIONS } from "../src/profile/Operation.ts";
import type { Change, StoredOperation } from "../src/profile/Operation.ts";
import { Profile } from "../src/profile/Profile.aggregate.ts";
import { Progress } from "../src/profile/Progress.view.ts";
import { RunAlreadyFinished } from "../src/profile/RunAlreadyFinished.rejection.ts";
import { RunNotActive } from "../src/profile/RunNotActive.rejection.ts";
import {
  RunInProgress,
  RunStarted,
  StartRun,
} from "../src/profile/StartRun.command.ts";
import {
  OperationNotFound,
  OperationUndone,
  UndoOperation,
} from "../src/profile/UndoOperation.command.ts";
import type * as ProgressState from "../src/Progress.ts";
import { SteamAchievements } from "../src/steam/SteamAchievements.query.ts";
import {
  arca,
  garlic,
  hollowHeart,
  otherRunId,
  player,
  runId,
  secret,
  setup,
  steamAnswers,
  stranger,
} from "./fixtures.ts";

const achievements = { achieved: ["GARLIC"], tracked: ["GARLIC"] };

const fewChickens = { defeated: 10, found: { ROAST: 1 } };
const manyChickens = { defeated: 90, found: { ROAST: 9 } };

const story = Story.make(Guide, {
  layer: GuideHandlers.pipe(Layer.provide(steamAnswers(achievements))),
});

/** Under another name, or the linter takes it for a promise. */
const committed = Story.then;

const profile = Profile.ref(player);
const signedIn = Story.provide(CurrentActor, { profileId: player });
const at = "2026-01-01T00:00:00.000Z";

const mark = (
  entryId: Catalog.EntryId,
  status: ProgressState.ManualMark["status"] = "confirmed"
) => new MarkEntries({ marks: [{ entryId, status }], profileId: player });

const start = (id = runId) =>
  new StartRun({
    guide: { step: 1 },
    objectives: [garlic, hollowHeart],
    profileId: player,
    runId: id,
  });

const finish = (
  achieved: readonly Catalog.EntryId[],
  id = runId,
  findings: readonly Catalog.EntryId[] = []
) => new FinishRun({ achieved, findings, profileId: player, runId: id });

const importing = (
  options: Partial<
    Pick<
      ApplyImport,
      "counters" | "expectedRevision" | "present" | "resolutions"
    >
  >
) =>
  new ApplyImport({
    expectedRevision: 0,
    present: [],
    profileId: player,
    resolutions: [],
    source: "save",
    ...options,
  });

const undo = (operationId: string) =>
  new UndoOperation({ operationId, profileId: player });

const confirmedBy = (
  ...sources: ProgressState.Source[]
): ProgressState.Mark => ({
  sources,
  status: "confirmed",
});

const denied: ProgressState.Mark = { sources: ["manual"], status: "denied" };

/** The operation that takes the progress to `revision`, and what it leaves. */
const recorded = (
  revision: number,
  options: {
    readonly changes: readonly Change[];
    readonly counters?: ProgressState.Counters;
    readonly kind?: ProgressState.Operation["kind"];
    readonly marks: readonly (ProgressState.Mark | null)[];
    readonly run?: StoredOperation["run"];
    readonly summary?: Partial<ProgressState.Summary>;
  }
) => ({
  operation: {
    at,
    changes: options.changes,
    ...(options.counters && { counters: options.counters }),
    kind: options.kind ?? "manual",
    operationId: `operation-${revision}`,
    run: options.run ?? null,
    summary: { cleared: 0, confirmed: 0, denied: 0, ...options.summary },
    undone: false,
  },
  updates: Array.map(options.changes, ({ entryId }, index) => ({
    entryId,
    mark: options.marks[index] ?? null,
  })),
});

const change = (
  entryId: Catalog.EntryId,
  source: ProgressState.Source,
  status: Change["status"] = "confirmed"
): Change => ({ entryId, source, status });

const markedByHand = (revision: number, entryId: Catalog.EntryId) =>
  new EntriesMarked(
    recorded(revision, {
      changes: [change(entryId, "manual")],
      marks: [confirmedBy("manual")],
      summary: { confirmed: 1 },
    })
  );

const deniedByHand = (revision: number, entryId: Catalog.EntryId) =>
  new EntriesMarked(
    recorded(revision, {
      changes: [change(entryId, "manual", "denied")],
      marks: [denied],
      summary: { denied: 1 },
    })
  );

const imported = (revision: number, entryId: Catalog.EntryId) =>
  new ImportApplied(
    recorded(revision, {
      changes: [change(entryId, "save")],
      kind: "import",
      marks: [confirmedBy("save")],
      summary: { confirmed: 1 },
    })
  );

const runStarted = (id = runId) =>
  new RunStarted({
    run: {
      guide: { step: 1 },
      objectives: [garlic, hollowHeart],
      runId: id,
      startedAt: at,
    },
  });

const runFinished = (revision: number, entryId: Catalog.EntryId, id = runId) =>
  new RunFinished(
    recorded(revision, {
      changes: [change(entryId, "run")],
      kind: "run",
      marks: [confirmedBy("run")],
      run: { confirmed: [entryId], runId: id },
      summary: { confirmed: 1 },
    })
  );

const undone = (operationId: string, entryId: Catalog.EntryId) =>
  new OperationUndone({ operationId, updates: [{ entryId, mark: null }] });

const counted = (revision: number, counters: ProgressState.Counters) =>
  new ImportApplied(
    recorded(revision, { changes: [], counters, kind: "import", marks: [] })
  );

const countersAre = (counters: ProgressState.Counters | undefined) =>
  Story.view(Progress, profile, (progress) => {
    assert.deepStrictEqual(progress?.counters, counters);
  });

const marksAre = (marks: ProgressState.Marks) =>
  Story.view(Progress, profile, (progress) => {
    assert.deepStrictEqual(progress?.marks, marks);
  });

describe("game setup", () => {
  it.effect("changing the version keeps what was completed", () =>
    story(
      signedIn,
      Story.when(new ConfigureProfile({ profileId: player, setup })),
      committed(profile, new ProfileConfigured({ setup })),
      Story.when(mark(secret)),
      committed(profile, markedByHand(1, secret)),
      Story.when(
        new ConfigureProfile({
          profileId: player,
          setup: { ...setup, gameVersion: "1.14" },
        })
      ),
      committed(
        profile,
        new ProfileConfigured({ setup: { ...setup, gameVersion: "1.14" } })
      ),
      marksAre({ [secret]: confirmedBy("manual") })
    )
  );
});

describe("marks by hand", () => {
  it.effect("saying the same twice changes nothing", () =>
    story(
      signedIn,
      Story.when(mark(secret)),
      committed(profile, markedByHand(1, secret)),
      Story.when(mark(secret)),
      committed(profile)
    )
  );

  it.effect("unknown withdraws a denial", () =>
    story(
      Story.given(profile, deniedByHand(1, secret)),
      signedIn,
      marksAre({ [secret]: denied }),
      Story.when(mark(secret, "unknown")),
      committed(
        profile,
        new EntriesMarked(
          recorded(2, {
            changes: [change(secret, "manual", "unknown")],
            marks: [null],
            summary: { cleared: 1 },
          })
        )
      ),
      marksAre({})
    )
  );
});

describe("imports", () => {
  it.effect("an old save and an undone run keep a secret marked by hand", () =>
    story(
      Story.given(
        profile,
        markedByHand(1, secret),
        runStarted(),
        runFinished(2, garlic)
      ),
      signedIn,
      Story.when(importing({ expectedRevision: 2, present: [arca] })),
      committed(profile, imported(3, arca)),
      Story.when(undo("operation-2")),
      committed(
        profile,
        new OperationUndone({
          operationId: "operation-2",
          updates: [{ entryId: garlic, mark: null }],
        })
      ),
      marksAre({
        [arca]: confirmedBy("save"),
        [secret]: confirmedBy("manual"),
      })
    )
  );

  it.effect("the same import twice is applied once", () =>
    story(
      signedIn,
      Story.when(importing({ present: [arca] })),
      committed(profile, imported(1, arca)),
      Story.when(importing({ expectedRevision: 1, present: [arca] })),
      committed(profile)
    )
  );

  it.effect(
    "only an explicit choice removes a mark, and undo restores it",
    () =>
      story(
        Story.given(profile, markedByHand(1, secret)),
        signedIn,
        Story.when(
          importing({
            expectedRevision: 1,
            resolutions: [{ entryId: secret, keep: "mine" }],
          })
        ),
        committed(profile),
        Story.when(
          importing({
            expectedRevision: 1,
            resolutions: [{ entryId: secret, keep: "import" }],
          })
        ),
        committed(
          profile,
          new ImportApplied(
            recorded(2, {
              changes: [change(secret, "save", "unknown")],
              kind: "import",
              marks: [null],
              summary: { cleared: 1 },
            })
          )
        ),
        marksAre({}),
        Story.when(undo("operation-2")),
        committed(
          profile,
          new OperationUndone({
            operationId: "operation-2",
            updates: [{ entryId: secret, mark: confirmedBy("manual") }],
          })
        ),
        marksAre({ [secret]: confirmedBy("manual") })
      )
  );

  it.effect("a denial by hand wins until the player accepts the import", () =>
    story(
      Story.given(profile, deniedByHand(1, arca)),
      signedIn,
      Story.when(importing({ expectedRevision: 1, present: [arca] })),
      committed(profile),
      Story.when(
        importing({
          expectedRevision: 1,
          present: [arca],
          resolutions: [{ entryId: arca, keep: "import" }],
        })
      ),
      committed(profile, imported(2, arca)),
      marksAre({ [arca]: confirmedBy("save") })
    )
  );

  it.effect("a save with nothing new but its totals is still saved, once", () =>
    story(
      signedIn,
      Story.when(importing({ counters: fewChickens })),
      committed(profile, counted(1, fewChickens)),
      Story.when(
        importing({ counters: { ...fewChickens }, expectedRevision: 1 })
      ),
      committed(profile),
      countersAre(fewChickens)
    )
  );

  it.effect("undoing an import brings back the totals before it", () =>
    story(
      Story.given(profile, counted(1, fewChickens), counted(2, manyChickens)),
      signedIn,
      countersAre(manyChickens),
      Story.when(undo("operation-2")),
      committed(
        profile,
        new OperationUndone({
          counters: fewChickens,
          operationId: "operation-2",
          updates: [],
        })
      ),
      countersAre(fewChickens),
      Story.when(undo("operation-1")),
      committed(
        profile,
        new OperationUndone({ operationId: "operation-1", updates: [] })
      ),
      countersAre(undefined)
    )
  );

  const reviewed: ProgressState.Marks = {
    [arca]: confirmedBy("save"),
    [garlic]: denied,
    [secret]: confirmedBy("manual"),
  };
  const wholeSave: ProgressState.Observation = {
    covered: [arca, garlic, hollowHeart, secret],
    present: [arca, garlic, hollowHeart, secret],
    source: "save",
    unmapped: [],
  };

  for (const [name, { present }] of [
    ["the whole save", wholeSave],
    ["only what is pending", pendingImport({ marks: reviewed }, wholeSave)],
  ] as const) {
    it.effect(`sending ${name} saves and undoes the same`, () =>
      story(
        Story.given(
          profile,
          imported(1, arca),
          markedByHand(2, secret),
          deniedByHand(3, garlic)
        ),
        signedIn,
        marksAre(reviewed),
        Story.when(
          importing({
            expectedRevision: 3,
            present,
            resolutions: [{ entryId: garlic, keep: "import" }],
          })
        ),
        committed(
          profile,
          new ImportApplied(
            recorded(4, {
              changes: [
                change(garlic, "save"),
                change(hollowHeart, "save"),
                change(secret, "save"),
              ],
              kind: "import",
              marks: [
                confirmedBy("save"),
                confirmedBy("save"),
                confirmedBy("manual", "save"),
              ],
              summary: { confirmed: 2 },
            })
          )
        ),
        Story.when(undo("operation-4")),
        committed(
          profile,
          new OperationUndone({
            operationId: "operation-4",
            updates: [
              { entryId: garlic, mark: denied },
              { entryId: hollowHeart, mark: null },
              { entryId: secret, mark: confirmedBy("manual") },
            ],
          })
        ),
        marksAre(reviewed)
      )
    );
  }

  it.effect("differences reviewed on old progress are refused", () =>
    story(
      Story.given(profile, markedByHand(1, secret)),
      signedIn,
      Story.when(importing({ expectedRevision: 0, present: [arca] })),
      Story.rejected(new StalePreview({ revision: 1 }))
    )
  );
});

describe("runs", () => {
  it.effect(
    "confirms what was achieved and found, never what was planned",
    () =>
      story(
        signedIn,
        Story.when(start()),
        committed(profile, runStarted()),
        Story.when(finish([garlic], runId, [secret])),
        committed(
          profile,
          new RunFinished(
            recorded(1, {
              changes: [change(garlic, "run"), change(secret, "run")],
              kind: "run",
              marks: [confirmedBy("run"), confirmedBy("run")],
              run: { confirmed: [garlic, secret], runId },
              summary: { confirmed: 2 },
            })
          )
        ),
        marksAre({
          [garlic]: confirmedBy("run"),
          [secret]: confirmedBy("run"),
        }),
        Story.view(Progress, profile, { activeRun: null, revision: 1 })
      )
  );

  it.effect("the same run confirmed on two devices counts once", () =>
    story(
      Story.given(profile, runStarted(), runFinished(1, garlic)),
      signedIn,
      Story.when(finish([garlic])),
      committed(profile),
      Story.when(finish([garlic, hollowHeart])),
      Story.rejected(new RunAlreadyFinished({ operationId: "operation-1" }))
    )
  );

  it.effect("a late confirmation does not bring back an undone run", () =>
    story(
      Story.given(profile, runStarted(), runFinished(1, garlic)),
      signedIn,
      Story.when(undo("operation-1")),
      committed(
        profile,
        new OperationUndone({
          operationId: "operation-1",
          updates: [{ entryId: garlic, mark: null }],
        })
      ),
      Story.when(finish([garlic])),
      Story.rejected(new RunAlreadyFinished({ operationId: "operation-1" })),
      Story.when(start()),
      Story.rejected(new RunAlreadyFinished({ operationId: "operation-1" })),
      Story.when(new DiscardRun({ profileId: player, runId })),
      Story.rejected(new RunAlreadyFinished({ operationId: "operation-1" }))
    )
  );

  it.effect(
    "there is one run at a time, and starting it again is a retry",
    () =>
      story(
        Story.given(profile, runStarted()),
        signedIn,
        Story.when(start()),
        committed(profile),
        Story.when(start(otherRunId)),
        Story.rejected(new RunInProgress({ runId }))
      )
  );

  it.effect("the guide can be adapted while the run is open", () =>
    story(
      Story.given(profile, runStarted()),
      signedIn,
      Story.when(
        new AdaptRun({
          guide: { step: 2 },
          objectives: [garlic],
          profileId: player,
          replaces: { step: 1 },
          runId,
        })
      ),
      committed(
        profile,
        new RunAdapted({ guide: { step: 2 }, objectives: [garlic] })
      ),
      Story.view(Progress, profile, (progress) => {
        assert.deepStrictEqual(progress?.activeRun?.guide, { step: 2 });
      }),
      Story.when(
        new AdaptRun({
          guide: {},
          objectives: [],
          profileId: player,
          replaces: { step: 2 },
          runId: otherRunId,
        })
      ),
      Story.rejected(new RunNotActive())
    )
  );

  it.effect("a guide changed on another device is not replaced", () =>
    story(
      Story.given(
        profile,
        runStarted(),
        new RunAdapted({ guide: { step: 2 }, objectives: [garlic] })
      ),
      signedIn,
      Story.when(
        new AdaptRun({
          guide: { step: 3 },
          objectives: [garlic],
          profileId: player,
          replaces: { step: 1 },
          runId,
        })
      ),
      Story.rejected(new GuideChanged({ guide: { step: 2 } })),
      committed(profile)
    )
  );

  it.effect("a discarded run confirms nothing", () =>
    story(
      Story.given(profile, runStarted()),
      signedIn,
      Story.when(new DiscardRun({ profileId: player, runId })),
      committed(profile, new RunDiscarded({ runId })),
      Story.when(new DiscardRun({ profileId: player, runId })),
      committed(profile),
      Story.when(finish([garlic])),
      Story.rejected(new RunNotActive()),
      marksAre({})
    )
  );
});

describe("undo", () => {
  it.effect("keeps what another source also confirmed", () =>
    story(
      Story.given(
        profile,
        runStarted(),
        runFinished(1, garlic),
        new ImportApplied(
          recorded(2, {
            changes: [change(garlic, "steam")],
            kind: "import",
            marks: [confirmedBy("steam", "run")],
          })
        )
      ),
      signedIn,
      Story.when(undo("operation-1")),
      committed(
        profile,
        new OperationUndone({
          operationId: "operation-1",
          updates: [{ entryId: garlic, mark: confirmedBy("steam") }],
        })
      ),
      marksAre({ [garlic]: confirmedBy("steam") })
    )
  );

  it.effect("undoing twice is undoing once", () =>
    story(
      Story.given(
        profile,
        markedByHand(1, secret),
        new OperationUndone({
          operationId: "operation-1",
          updates: [{ entryId: secret, mark: null }],
        })
      ),
      signedIn,
      Story.when(undo("operation-1")),
      committed(profile),
      Story.when(undo("operation-9")),
      Story.rejected(new OperationNotFound())
    )
  );
});

describe("an objective that needs one run per character", () => {
  const maria = "achievement:TP_Maria_unlock";
  const shanoa = Catalog.completedWith("character:shanoa");
  const juste = Catalog.completedWith("character:juste-belmont");

  for (const [name, step] of [
    ["Shanoa", shanoa],
    ["Juste", juste],
  ] as const) {
    it.effect(`keeps the run with ${name} until it is undone`, () =>
      story(
        signedIn,
        Story.when(start()),
        committed(profile, runStarted()),
        Story.when(finish([step])),
        committed(profile, runFinished(1, step)),
        Story.when(finish([step])),
        committed(profile),
        marksAre({ [step]: confirmedBy("run") }),
        Story.when(start(otherRunId)),
        committed(profile, runStarted(otherRunId)),
        Story.when(finish([maria], otherRunId)),
        committed(profile, runFinished(2, maria, otherRunId)),
        marksAre({ [maria]: confirmedBy("run"), [step]: confirmedBy("run") }),
        Story.when(undo("operation-2")),
        committed(profile, undone("operation-2", maria)),
        marksAre({ [step]: confirmedBy("run") }),
        Story.when(undo("operation-1")),
        committed(profile, undone("operation-1", step)),
        marksAre({})
      )
    );
  }

  it.effect("a step also said by hand outlives undoing its run", () =>
    story(
      Story.given(profile, runStarted(), runFinished(1, shanoa)),
      signedIn,
      Story.when(mark(shanoa)),
      committed(
        profile,
        new EntriesMarked(
          recorded(2, {
            changes: [change(shanoa, "manual")],
            marks: [confirmedBy("manual", "run")],
          })
        )
      ),
      Story.when(undo("operation-1")),
      committed(
        profile,
        new OperationUndone({
          operationId: "operation-1",
          updates: [{ entryId: shanoa, mark: confirmedBy("manual") }],
        })
      ),
      marksAre({ [shanoa]: confirmedBy("manual") })
    )
  );

  it.effect("a save leaves alone the steps it says nothing about", () =>
    story(
      Story.given(profile, runStarted(), runFinished(1, shanoa)),
      signedIn,
      Story.when(importing({ expectedRevision: 1, present: [arca] })),
      committed(profile, imported(2, arca)),
      marksAre({ [arca]: confirmedBy("save"), [shanoa]: confirmedBy("run") })
    )
  );

  it.effect("a step too old to be undone is not forgotten", () =>
    story(
      Story.given(
        profile,
        runStarted(),
        runFinished(1, shanoa),
        ...Array.makeBy(MAX_OPERATIONS, (index) =>
          markedByHand(index + 2, `secret:filler-${index}`)
        )
      ),
      signedIn,
      Story.when(undo("operation-1")),
      Story.rejected(new OperationNotFound()),
      // Marked again it changes nothing: the aggregate remembers it too.
      Story.when(start(otherRunId)),
      committed(profile, runStarted(otherRunId)),
      Story.when(finish([shanoa], otherRunId)),
      committed(
        profile,
        new RunFinished(
          recorded(MAX_OPERATIONS + 2, {
            changes: [],
            kind: "run",
            marks: [],
            run: { confirmed: [shanoa], runId: otherRunId },
          })
        )
      ),
      Story.view(Progress, profile, (progress) => {
        assert.deepStrictEqual(progress?.marks[shanoa], confirmedBy("run"));
      })
    )
  );
});

describe("privacy", () => {
  const asStranger = Story.provide(CurrentActor, { profileId: stranger });
  const commands = [
    new ConfigureProfile({ profileId: player, setup }),
    mark(secret),
    importing({ present: [arca] }),
    start(),
    new AdaptRun({
      guide: {},
      objectives: [],
      profileId: player,
      replaces: {},
      runId,
    }),
    finish([garlic]),
    new DiscardRun({ profileId: player, runId }),
    undo("operation-1"),
  ] as const;

  for (const command of commands) {
    it.effect(`refuses ${command._tag} from another player`, () =>
      story(
        asStranger,
        Story.when(command),
        Story.rejected(new NotOwner()),
        committed(profile)
      )
    );
  }

  it.effect("answers a Steam query only about oneself", () =>
    story(
      signedIn,
      Story.query(SteamAchievements, { profileId: player }, achievements),
      asStranger,
      Story.query(SteamAchievements, { profileId: player }),
      Story.rejected(new NotOwner())
    )
  );
});
