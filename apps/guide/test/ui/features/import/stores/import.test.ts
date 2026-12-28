import { Array } from "effect";
import { describe, expect, it } from "vitest";

import type { Progress } from "#contracts";
import * as Import from "#ui/features/import/stores/import.ts";

const { Message } = Import;

const preview: Progress.ImportPreview = {
  additions: ["achievement:arca"],
  discrepancies: [
    { entryId: "secret:x", reason: "missing" },
    { entryId: "character:arca", reason: "denied" },
  ],
  unmapped: [],
};

const observation: Progress.Observation = {
  covered: ["achievement:arca", "secret:x", "character:arca"],
  present: ["achievement:arca", "character:arca"],
  source: "steam",
  unmapped: [],
};

const play = (messages: readonly Import.Message[]) =>
  Array.reduce(
    messages,
    [Import.Import.Idle(), []] as Import.Update,
    ([state, commands], message): Import.Update => {
      const [nextState, nextCommands] = Import.update(state, message);

      return [nextState, [...commands, ...nextCommands]];
    }
  );

const reviewing = [
  Message.RequestedImport({ source: "steam" }),
  Message.ReceivedPreview({ expectedRevision: 3, observation, preview }),
];

describe("importar", () => {
  it("conserva lo marcado a mano salvo lo que el jugador acepta", () => {
    const [, commands] = play([
      ...reviewing,
      Message.ToggledDiscrepancy({ entryId: "character:arca" }),
      Message.ConfirmedImport(),
    ]);

    expect(commands.at(-1)).toMatchObject({
      expectedRevision: 3,
      observation,
      resolutions: [
        { entryId: "secret:x", keep: "mine" },
        { entryId: "character:arca", keep: "import" },
      ],
    });
  });

  it("guarda los contadores aunque no haya nada más que añadir", () => {
    const [, commands] = play([
      Message.RequestedImport({ source: "save" }),
      Message.ReceivedPreview({
        expectedRevision: 3,
        observation: {
          counters: { defeated: 1000, found: {} },
          covered: [],
          present: [],
          source: "save",
          unmapped: [],
        },
        preview: { additions: [], discrepancies: [], unmapped: [] },
      }),
      Message.ConfirmedImport(),
    ]);

    expect(commands.at(-1)).toMatchObject({
      _tag: "Apply",
      observation: { counters: { defeated: 1000 } },
    });
  });

  it("confirmar dos veces guarda una sola", () => {
    const [, commands] = play([
      ...reviewing,
      Message.ConfirmedImport(),
      Message.ConfirmedImport(),
    ]);

    expect(Array.filter(commands, Import.Command.$is("Apply"))).toHaveLength(1);
  });

  it("si el perfil cambió, vuelve a leer en vez de pisar cambios", () => {
    const [state, commands] = play([
      ...reviewing,
      Message.ConfirmedImport(),
      Message.FoundStaleRevision({ revision: 5 }),
    ]);

    expect(state).toMatchObject({ _tag: "Reading", source: "steam" });
    expect(commands.at(-1)).toMatchObject({ _tag: "Read", minimumRevision: 5 });
  });

  it("si falla al guardar, vuelve a la revisión con lo elegido", () => {
    const [state] = play([
      ...reviewing,
      Message.ToggledDiscrepancy({ entryId: "secret:x" }),
      Message.ConfirmedImport(),
      Message.FailedImport({ reason: "sin conexión" }),
    ]);

    expect(state).toMatchObject({ _tag: "Reviewing", accepted: ["secret:x"] });
  });

  it("una respuesta que llega tras cancelar no reabre la revisión", () => {
    const [state] = play([
      Message.RequestedImport({ source: "steam" }),
      Message.CancelledImport(),
      Message.ReceivedPreview({ expectedRevision: 3, observation, preview }),
    ]);

    expect(state).toMatchObject({ _tag: "Idle" });
  });

  it("descarta los logros de Steam si ya se eligió leer el guardado", () => {
    const [state] = play([
      Message.RequestedImport({ source: "steam" }),
      Message.RequestedImport({ source: "save" }),
      Message.ReceivedPreview({ expectedRevision: 3, observation, preview }),
    ]);

    expect(state).toMatchObject({ _tag: "Reading", source: "save" });
  });
});
