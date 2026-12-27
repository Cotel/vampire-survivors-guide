import { DateTime, Option } from "effect";

const date = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});

/** A moment the server wrote, as the player reads it. */
export const timeOf = (at: string): string =>
  Option.match(DateTime.make(at), {
    onNone: () => at,
    onSome: DateTime.formatIntl(date),
  });
