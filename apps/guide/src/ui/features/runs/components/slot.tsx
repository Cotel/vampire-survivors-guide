import { Sprite } from "#ui/components/sprite.tsx";

import { withSoftBreaks } from "../utils/soft-breaks.ts";

export type SlotLook = "Needed" | "Optional";

interface SlotProps {
  readonly id: string;
  readonly name: string;
  readonly isHeld?: boolean;
  readonly isSelected: boolean;
  readonly look: SlotLook;
  readonly onSelect: () => void;
}

const labelOf = ({
  isHeld,
  look,
  name,
}: Pick<SlotProps, "isHeld" | "look" | "name">): string =>
  `${name}${look === "Needed" ? ", needed" : ""}${isHeld === true ? ", got it" : ""}`;

/** One square of the build, as in the game's level-up screen. */
export const Slot = ({
  id,
  isHeld,
  isSelected,
  look,
  name,
  onSelect,
}: SlotProps) => (
  <button
    aria-label={labelOf({ isHeld: isHeld === true, look, name })}
    aria-pressed={isSelected}
    className="slot-button"
    data-held={isHeld === true}
    data-look={look}
    onClick={onSelect}
    type="button"
  >
    <span className="slot">
      <Sprite id={id} name={name} />
    </span>
    <span className="slot-name">{withSoftBreaks(name)}</span>
  </button>
);
