import { Array } from "effect";

import type { Planner } from "#contracts";

import { Sprite } from "../components/index.ts";

const counters = [
  { key: "achievement", picture: "relic:great-gospel", title: "Achievements" },
  { key: "unlock", picture: "pickup:treasure-chest", title: "Unlocks" },
  { key: "collection", picture: "passive:clover", title: "Collection" },
  { key: "secret", picture: "relic:randomazzo", title: "Secrets" },
] as const;

export const CounterPanel = ({ progress }: Pick<Planner.Plan, "progress">) => (
  <section aria-label="Your progress" className="panel grey">
    <h2>Your 100%</h2>
    <dl className="counters">
      {Array.map(counters, ({ key, picture, title }) => (
        <div key={key}>
          <dt>
            <Sprite id={picture} name={title} />
            {title}
          </dt>
          <dd>
            {progress[key].done}/{progress[key].total}
          </dd>
        </div>
      ))}
    </dl>
  </section>
);
