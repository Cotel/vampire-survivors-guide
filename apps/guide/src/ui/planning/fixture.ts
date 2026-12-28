import type { Catalog, Planner } from "#contracts";

export const catalog: Catalog.Catalog = {
  bindings: [],
  builds: [],
  catalogVersion: "test",
  entities: [],
  gameVersion: "test",
  gaps: [],
  objectives: [],
  packs: [],
  platform: "steam",
  ratings: [],
  recipes: [],
  schemaVersion: 1,
  sources: [],
};

export const request: Planner.PlanRequest = {
  dlcs: [],
  marks: {},
  skippedQuestions: [],
  vetoes: { characters: [], items: [], stages: [] },
};
