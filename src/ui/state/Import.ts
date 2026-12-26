import { Array, Data, Option } from "effect";

import type { Progress } from "#contracts";

// oxlint-disable-next-line typescript/no-generated-empty-object-type -- Data.TaggedEnum needs `{}` for a variant without fields.
type Empty = Record<never, never>;

export type Import = Data.TaggedEnum<{
  Idle: Empty;
  Reading: { readonly source: Progress.ImportSource };
  Reviewing: {
    readonly source: Progress.ImportSource;
    readonly preview: Progress.ImportPreview;
    readonly expectedRevision: number;
    readonly accepted: readonly string[];
    readonly maybeFailure: Option.Option<string>;
  };
  Applying: {
    readonly source: Progress.ImportSource;
    readonly preview: Progress.ImportPreview;
    readonly expectedRevision: number;
    readonly accepted: readonly string[];
  };
  Applied: { readonly added: number };
  Failed: { readonly source: Progress.ImportSource; readonly reason: string };
}>;
export const Import = Data.taggedEnum<Import>();

export type Message = Data.TaggedEnum<{
  RequestedImport: { readonly source: Progress.ImportSource };
  ReceivedPreview: {
    readonly preview: Progress.ImportPreview;
    readonly expectedRevision: number;
  };
  FailedReading: { readonly reason: string };
  ToggledDiscrepancy: { readonly entryId: string };
  ConfirmedImport: Empty;
  SucceededImport: Empty;
  /** The profile changed meanwhile: read again so the player reviews fresh data. */
  FoundStaleRevision: Empty;
  FailedImport: { readonly reason: string };
  CancelledImport: Empty;
}>;
export const Message = Data.taggedEnum<Message>();

export type Command = Data.TaggedEnum<{
  Read: { readonly source: Progress.ImportSource };
  Apply: {
    readonly source: Progress.ImportSource;
    readonly expectedRevision: number;
    readonly resolutions: readonly Progress.Resolution[];
  };
}>;
export const Command = Data.taggedEnum<Command>();

export type Update = readonly [Import, readonly Command[]];

const resolutions = ({
  accepted,
  preview,
}: Data.TaggedEnum.Value<
  Import,
  "Reviewing"
>): readonly Progress.Resolution[] =>
  Array.map(preview.discrepancies, ({ entryId }) => ({
    entryId,
    keep: accepted.includes(entryId) ? "import" : "mine",
  }));

export const hasChanges = ({
  accepted,
  preview,
}: Data.TaggedEnum.Value<Import, "Reviewing">): boolean =>
  Array.isReadonlyArrayNonEmpty(preview.additions) ||
  Array.isReadonlyArrayNonEmpty(accepted);

export const update = (state: Import, message: Message): Update =>
  Message.$match(message, {
    CancelledImport: (): Update => [Import.Idle(), []],
    ConfirmedImport: (): Update =>
      Import.$is("Reviewing")(state) && hasChanges(state)
        ? [
            Import.Applying({
              accepted: state.accepted,
              expectedRevision: state.expectedRevision,
              preview: state.preview,
              source: state.source,
            }),
            [
              Command.Apply({
                expectedRevision: state.expectedRevision,
                resolutions: resolutions(state),
                source: state.source,
              }),
            ],
          ]
        : [state, []],
    FailedImport: ({ reason }): Update =>
      Import.$is("Applying")(state)
        ? [
            Import.Reviewing({
              accepted: state.accepted,
              expectedRevision: state.expectedRevision,
              maybeFailure: Option.some(reason),
              preview: state.preview,
              source: state.source,
            }),
            [],
          ]
        : [state, []],
    FailedReading: ({ reason }): Update =>
      Import.$is("Reading")(state)
        ? [Import.Failed({ reason, source: state.source }), []]
        : [state, []],
    FoundStaleRevision: (): Update =>
      Import.$is("Applying")(state)
        ? [
            Import.Reading({ source: state.source }),
            [Command.Read({ source: state.source })],
          ]
        : [state, []],
    ReceivedPreview: ({ expectedRevision, preview }): Update =>
      Import.$is("Reading")(state)
        ? [
            Import.Reviewing({
              accepted: [],
              expectedRevision,
              maybeFailure: Option.none(),
              preview,
              source: state.source,
            }),
            [],
          ]
        : [state, []],
    RequestedImport: ({ source }): Update =>
      Import.$is("Applying")(state)
        ? [state, []]
        : [Import.Reading({ source }), [Command.Read({ source })]],
    SucceededImport: (): Update =>
      Import.$is("Applying")(state)
        ? [
            Import.Applied({
              added: state.preview.additions.length + state.accepted.length,
            }),
            [],
          ]
        : [state, []],
    ToggledDiscrepancy: ({ entryId }): Update =>
      Import.$is("Reviewing")(state)
        ? [
            Import.Reviewing({
              ...state,
              accepted: state.accepted.includes(entryId)
                ? Array.filter(state.accepted, (id) => id !== entryId)
                : [...state.accepted, entryId],
            }),
            [],
          ]
        : [state, []],
  });
