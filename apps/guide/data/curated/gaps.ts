import type { Catalog } from "#contracts";

/** What the catalog as a whole does not know. */
export const GAPS: readonly Catalog.Gap[] = [
  {
    blocksCertification: true,
    description:
      "The wiki introduction mentions 512 Collection entries, but its tables add up to 529. The tables are used, without the three items that every new profile already has.",
    id: "collection-total",
    scope: "collection",
  },
  {
    blocksCertification: true,
    description:
      "Save file ids come from the wiki. They have been checked against one real save, which does not have everything: the rest may be wrong. Eight Gemini counterparts and 13 Darkanas have no known id, so an import never finds them.",
    id: "save-ids",
    scope: "bindings",
  },
  {
    description:
      "For evolutions added after version 1.0, the passive item is required at max level. This is a cautious assumption: for some of them, just carrying it may be enough.",
    id: "maxed-catalysts",
    scope: "recipes",
  },
  {
    description:
      "PowerUps and Adventures are left out, except for the four adventures that grant an achievement.",
    id: "out-of-scope",
    scope: "objectives",
  },
  {
    description:
      "Steam lists another downloadable content (5241360) that is not released. It is not in the catalog.",
    id: "future-dlc",
    scope: "packs",
  },
  {
    description:
      "Bioness' builds and ratings date from July 1, 2025. They do not cover later content, and do not rate the variants of Diva No. 5, Reborn She-Moon Eeta, Unblinded Imelda or Retired Poe, which are not separate characters here.",
    id: "bioness-date",
    scope: "builds",
  },
  {
    description:
      'The sources do not say how long each run takes or how much it adds to a cumulative total. Routes without a minute do not know it, and no cumulative total has "perRun".',
    id: "run-times",
    scope: "objectives",
  },
  {
    description:
      "That 8,000 enemies fit in 30 minutes is a deduction: the game asks for 100,000 in a single run with several characters. The source does not state it.",
    id: "defeats-in-a-run",
    scope: "objectives",
  },
  {
    blocksCertification: true,
    description:
      "The save totals that count towards each objective come from the wiki. In one real save they agree with the achievements already done, but not all are done. Bats, shooting enemies, self-destructing enemies, and Scarleton and Skulorosso have no link: it is not known what the game counts.",
    id: "enemy-ids",
    scope: "bindings",
  },
  {
    description:
      "Cheese, corn, pie, Starry Heavens, Lavatrix Machina and Weird Souls Purifier have no id in the wiki. No objective counts these items.",
    id: "pickup-ids",
    scope: "entities",
  },
];
