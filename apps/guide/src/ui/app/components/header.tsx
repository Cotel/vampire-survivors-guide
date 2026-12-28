import { useAtomValue } from "@effect/atom-react";
import { Array, Option } from "effect";

import { sessionAtom } from "#ui/stores/session-atom.ts";

import * as View from "../stores/view.ts";

export const Header = () => {
  const view = useAtomValue(View.viewAtom);
  const { maybePlan } = useAtomValue(sessionAtom);

  return (
    <header>
      {/* Always takes its room: if it came later, it would push what is being tapped. */}
      <p className="count" data-ready={Option.isSome(maybePlan)}>
        <img alt="" height={30} src="/art/chest.png" width={32} />
        {Option.match(maybePlan, {
          onNone: () => "0/0",
          onSome: ({ progress: { unique } }) =>
            `${unique.done}/${unique.total}`,
        })}
      </p>
      <nav aria-label="Sections">
        {Array.map(View.places, (place) => (
          <a
            aria-current={place.view === view ? "page" : undefined}
            className="button blue"
            href={place.address}
            key={place.view}
          >
            {place.title}
          </a>
        ))}
      </nav>
    </header>
  );
};
