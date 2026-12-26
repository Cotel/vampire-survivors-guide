import { Array, Option, pipe } from "effect";

import type { Catalog, Planner } from "#contracts";

type Reason = Planner.Blocker["reason"] | "dlc";

export interface Blocked {
  readonly fact?: string;
  readonly reason: Reason;
}

interface Text {
  readonly general: string;
  readonly naming?: (name: string) => string;
}

const texts: Readonly<Record<Reason, Text>> = {
  catalog: { general: "La guía aún no sabe cómo se consigue." },
  dlc: {
    general: "Necesita algo de un DLC que no tienes.",
    naming: (name) => `Necesita ${name}, que es de un DLC que no tienes.`,
  },
  later: { general: "Puedes conseguirlo ya, pero no en esta run." },
  luck: { general: "Depende de una suerte excepcional." },
  profile: {
    general: "Falta un dato de tu perfil para saber si puedes conseguirlo.",
    naming: (name) => `No sabemos si ya tienes ${name}.`,
  },
  requirement: {
    general: "Antes tienes que conseguir otra cosa en el juego.",
    naming: (name) => `Antes necesitas ${name}.`,
  },
  vetoed: { general: "Lo impide algo que has descartado para esta run." },
};

/** A secret keeps its name until the player opens its card. */
const findName = (
  { entities, objectives }: Pick<Catalog.Catalog, "entities" | "objectives">,
  id: string
): Option.Option<string> =>
  pipe(
    Array.findFirst(entities, (entity) => entity.id === id),
    Option.orElse(() =>
      Array.findFirst(
        objectives,
        (objective) => objective.id === id && !objective.spoiler
      )
    ),
    Option.map(({ name, nameEs }) => nameEs ?? name)
  );

/** Why a goal is out of the run, in the player's words. */
export const textOf = (
  catalog: Pick<Catalog.Catalog, "entities" | "objectives">,
  { fact, reason }: Blocked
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
