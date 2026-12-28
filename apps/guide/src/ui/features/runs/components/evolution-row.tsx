import { Array } from "effect";
import { Fragment } from "react";

import type { Catalog } from "#contracts";
import { Sprite } from "#ui/components/sprite.tsx";
import * as Lookup from "#ui/utils/lookup.ts";

import type * as Evolution from "../utils/evolution.ts";

interface IngredientProps {
  readonly catalog: Catalog.Catalog;
  readonly id: string;
  readonly isMissing?: boolean;
  readonly note?: string;
}

const Ingredient = ({ catalog, id, isMissing, note }: IngredientProps) => {
  const name = Lookup.nameById(catalog, id);

  return (
    <span className="ingredient" data-missing={isMissing === true}>
      <span className="slot small">
        <Sprite id={id} name={name} />
      </span>
      <span>
        {name}
        {note !== undefined && <small>{note}</small>}
        {isMissing === true && <small>Not in this build</small>}
      </span>
    </span>
  );
};

/** Ingredients on the left and the evolved weapon on the right, without a tap. */
export const EvolutionRow = ({
  catalog,
  evolution,
}: {
  readonly catalog: Catalog.Catalog;
  readonly evolution: Evolution.Evolution;
}) => {
  const { isGoal, missing, recipe } = evolution;
  const ingredients = [
    ...Array.map(recipe.bases, ({ item, level }) => ({
      item,
      note: level === undefined ? "Max level" : `Level ${level}`,
    })),
    ...Array.map(recipe.catalysts, ({ item, maxed }) => ({
      item,
      note: maxed ? "Max level" : "Any level",
    })),
  ];

  return (
    <li className="evolution">
      <span className="ingredients">
        {Array.map(ingredients, ({ item, note }, index) => (
          <Fragment key={item}>
            {index > 0 && <span className="sign">+</span>}
            <Ingredient
              catalog={catalog}
              id={item}
              isMissing={missing.includes(item)}
              note={note}
            />
          </Fragment>
        ))}
      </span>
      <span className="sign">
        <span aria-hidden="true">=</span>
        <span className="sr-only">makes</span>
      </span>
      <span className="result">
        <Ingredient catalog={catalog} id={recipe.result} />
        {isGoal && <span className="tag">Goal</span>}
      </span>
      {recipe.note !== undefined && <p className="hint">{recipe.note}</p>}
    </li>
  );
};
