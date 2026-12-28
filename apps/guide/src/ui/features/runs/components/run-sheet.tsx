import { Array, Option, pipe } from "effect";
import { useState } from "react";
import type { ComponentType } from "react";

import type { Catalog } from "#catalog";
import type { Planner } from "#planner/schema";
import { Sprite } from "#ui/components/sprite.tsx";
import * as Guide from "#ui/stores/guide.ts";
import { count } from "#ui/utils/count.ts";
import * as Lookup from "#ui/utils/lookup.ts";

import * as Evolution from "../utils/evolution.ts";
import { EvolutionRow } from "./evolution-row.tsx";
import { Slot } from "./slot.tsx";

const modeNames: Readonly<Record<Catalog.Mode, string>> = {
  arcanas: "Arcanas",
  darkanas: "Darkanas",
  endless: "Endless",
  hurry: "Hurry",
  hyper: "Hyper",
  inverse: "Inverse",
  "limit-break": "Limit Break",
  "random-events": "Random Events",
  "random-level-ups": "Random LevelUp",
};

const roleTexts: Readonly<
  Record<Planner.Piece["role"], (goals: number) => string>
> = {
  advice: () => "Suggested to survive. No goal needs it.",
  held: () => "You already carry it.",
  required: (goals) => `Needed for ${count(goals, "goal")}.`,
  starting: () => "Starting weapon.",
};

export interface PieceActionsProps {
  readonly name: string;
  readonly piece: Planner.Piece;
}

const list = new Intl.ListFormat("en", { type: "conjunction" });

const IfMissing = ({
  catalog,
  piece,
}: {
  readonly catalog: Catalog.Catalog;
  readonly piece: Planner.Piece;
}) => {
  const { ifMissing } = piece;

  if (ifMissing === undefined) {
    return null;
  }

  const namesOf = (ids: readonly string[]) =>
    list.format(Array.map(ids, (id) => Lookup.nameById(catalog, id)));

  return (
    <p className="hint">
      If it never shows up:{" "}
      {Array.isReadonlyArrayNonEmpty(ifMissing.use)
        ? `take ${namesOf(ifMissing.use)}.`
        : "go on without it."}
      {Array.isReadonlyArrayNonEmpty(ifMissing.loses) &&
        ` You lose ${count(ifMissing.loses.length, "goal")}: ${namesOf(ifMissing.loses)}.`}
      {Array.isReadonlyArrayNonEmpty(ifMissing.gains) &&
        ` You gain ${namesOf(ifMissing.gains)}.`}
    </p>
  );
};

interface RunSheetProps {
  readonly Actions: ComponentType<PieceActionsProps>;
  readonly catalog: Catalog.Catalog;
  readonly dlcs: readonly string[];
  readonly held?: readonly string[];
  readonly run: Planner.Run;
}

const nothing: readonly string[] = [];

/** The build at a glance: as many squares as it takes, and what each weapon turns into. */
export const RunSheet = ({
  Actions,
  catalog,
  dlcs,
  held = nothing,
  run,
}: RunSheetProps) => {
  const pieces = Guide.pieces(run);
  const [selectedId, setSelectedId] = useState("");
  const maybeSelected = pipe(
    Array.findFirst(pieces, ({ id }) => id === selectedId),
    Option.orElse(() => Array.head(pieces))
  );
  const selected = Option.getOrNull(maybeSelected);
  const evolutions = Evolution.inRun(catalog, { dlcs, run });
  const rows = [
    { pieces: run.weapons, title: "Weapons" },
    {
      pieces: Array.filter(run.passives, ({ fromFloor }) => !fromFloor),
      title: "Passives",
    },
    {
      pieces: Array.filter(run.passives, ({ fromFloor }) => fromFloor),
      title: "On the map, even with full slots",
    },
    { pieces: run.arcanas, title: "Arcanas" },
  ];
  const character = Lookup.nameById(catalog, run.character);
  const stage = Lookup.nameById(catalog, run.stage);

  return (
    <>
      <div className="pick">
        <figure className="picked character">
          <span className="corners">
            <Sprite id={run.character} name={character} />
          </span>
          <figcaption>{character}</figcaption>
        </figure>
        <figure className="picked stage">
          <span className="corners">
            <Sprite id={run.stage} name={stage} />
          </span>
          <figcaption>{stage}</figcaption>
        </figure>
      </div>
      <p className="facts">
        {run.openEnded ? "At least until minute " : "Until minute "}
        <b>{run.exitMinute}</b>
        {Array.isReadonlyArrayNonEmpty(run.modes) && (
          <>
            {" · Turn on "}
            <b>
              {list.format(Array.map(run.modes, (mode) => modeNames[mode]))}
            </b>
          </>
        )}
      </p>
      {Array.map(
        rows,
        (row) =>
          Array.isReadonlyArrayNonEmpty(row.pieces) && (
            <section aria-label={row.title} key={row.title}>
              <h3 className="label">{row.title}</h3>
              <div className="slots" data-kind={row.title}>
                {Array.map(row.pieces, ({ id, role }) => (
                  <Slot
                    id={id}
                    isHeld={held.includes(id)}
                    isSelected={id === selected?.id}
                    key={id}
                    look={role === "advice" ? "Optional" : "Needed"}
                    name={Lookup.nameById(catalog, id)}
                    onSelect={() => {
                      setSelectedId(id);
                    }}
                  />
                ))}
              </div>
            </section>
          )
      )}
      {selected !== null && (
        <section aria-label="Selected item" className="panel grey detail">
          <span className="slot">
            <Sprite
              id={selected.id}
              name={Lookup.nameById(catalog, selected.id)}
            />
          </span>
          <div>
            <h3>{Lookup.nameById(catalog, selected.id)}</h3>
            <p>{roleTexts[selected.role](selected.goals.length)}</p>
            <IfMissing catalog={catalog} piece={selected} />
            <Actions
              key={selected.id}
              name={Lookup.nameById(catalog, selected.id)}
              piece={selected}
            />
          </div>
        </section>
      )}
      {Array.isReadonlyArrayNonEmpty(evolutions) && (
        <section aria-label="Evolutions" className="evolutions">
          <h3 className="label">Evolutions</h3>
          <ul>
            {Array.map(evolutions, (evolution) => (
              <EvolutionRow
                catalog={catalog}
                evolution={evolution}
                key={evolution.recipe.id}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
};
