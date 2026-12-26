import type { Draft } from "../scripts/lib/Draft.ts";

/** Routes that the condition reader cannot derive, by Steam `api_name`. */
export const ACHIEVEMENTS: Readonly<Record<string, Draft>> = {
  EvolvePenshin: {
    collects: "weapon:penshin-fatcha",
    run: {
      items: [{ item: "weapon:penshin-fatcha", level: 1 }],
      minMinute: 10,
    },
    steps: [
      "Sube la forma de atún que elijas al nivel 6 y abre un cofre de jefe desde el minuto 10. No necesita pasivo.",
    ],
  },
};
