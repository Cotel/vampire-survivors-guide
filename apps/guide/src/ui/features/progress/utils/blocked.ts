import { Option, pipe } from "effect";

import type { Catalog } from "#catalog";
import type { Planner } from "#planner/schema";
import * as Lookup from "#ui/utils/lookup.ts";

type Reason = Planner.Blocker["reason"];

interface Text {
  readonly general: string;
  readonly naming?: (name: string) => string;
}

const texts: Readonly<Record<Reason, Text>> = {
  catalog: { general: "The guide doesn't know how to get it yet." },
  dlc: {
    general: "It needs something from a DLC you don't own.",
    naming: (name) => `It needs ${name}, from a DLC you don't own.`,
  },
  later: { general: "You can get it now, just not in this run." },
  luck: { general: "It takes exceptional luck." },
  profile: {
    general: "Your profile is missing something we need to know.",
    naming: (name) => `We don't know whether you have ${name}.`,
  },
  requirement: {
    general: "Something else in the game comes first.",
    naming: (name) => `You need ${name} first.`,
  },
  vetoed: { general: "Something you skipped for this run prevents it." },
};

/** A secret keeps its name until the player opens its card. */
const findName = (
  catalog: Pick<Catalog.Catalog, "entities" | "objectives">,
  id: string
): Option.Option<string> =>
  pipe(
    Lookup.findEntity(catalog, id),
    Option.orElse(() =>
      Option.filter(
        Lookup.findObjective(catalog, id),
        ({ spoiler }) => !spoiler
      )
    ),
    Option.map(Lookup.nameOf)
  );

/** Why a goal is out of the run, in the player's words. */
export const textOf = (
  catalog: Pick<Catalog.Catalog, "entities" | "objectives">,
  { fact, reason }: Pick<Planner.Blocker, "fact" | "reason">
): string => {
  const { general, naming } = texts[reason];

  return pipe(
    Option.all({
      name: Option.flatMap(Option.fromUndefinedOr(fact), (id) =>
        findName(catalog, id)
      ),
      toText: Option.fromUndefinedOr(naming),
    }),
    Option.match({
      onNone: () => general,
      onSome: ({ name, toText }) => toText(name),
    })
  );
};
