import { Array, String } from "effect";
import { useState } from "react";

const addressOf = (id: string): string =>
  `/sprites/${id.replace(":", "/")}.png`;

const initialsOf = (name: string): string =>
  Array.join(
    Array.map(Array.take(name.split(" "), 2), (word) => word.slice(0, 1)),
    ""
  ).toUpperCase();

interface SpriteProps {
  readonly id: string;
  /** Shown as initials when the entity has no picture. */
  readonly name: string;
}

/** Decorative: whoever uses it writes the name next to it. */
export const Sprite = ({ id, name }: SpriteProps) => {
  const [failedId, setFailedId] = useState("");

  if (String.isEmpty(id) || failedId === id) {
    return (
      <span aria-hidden="true" className="initials">
        {initialsOf(name)}
      </span>
    );
  }

  return (
    <img
      alt=""
      className="sprite"
      decoding="async"
      height={48}
      onError={() => {
        setFailedId(id);
      }}
      src={addressOf(id)}
      width={48}
    />
  );
};
