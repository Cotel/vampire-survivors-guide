import { recommended } from "@effect/tsgo/oxlint-presets";
import { defineConfig } from "oxlint";
import type { OxlintConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";
import vitest from "ultracite/oxlint/vitest";

import traits from "./tools/effect-traits/rules.json" with { type: "json" };

type Rules = NonNullable<OxlintConfig["rules"]>;

/** Traits that a linter can check, at the severity their author recommends. */
const traitRules = Object.fromEntries(
  traits.rules
    .filter(({ rule }) => !rule.startsWith("effect-ui/"))
    .map(({ rule, severity, options }) => [
      rule.replace(/^eslint\//u, ""),
      options ? [severity, ...options] : severity,
    ])
) as Rules;

const traitExemptions = traits.exempt.map(({ files, rule }) => ({
  files,
  rules: { [rule.replace(/^eslint\//u, "")]: "off" } as Rules,
}));

/** Fails when a folder imports something its layer must not know about. */
const fence = (files: string[], group: string[], message: string) => ({
  files,
  rules: {
    "no-restricted-imports": ["error", { patterns: [{ group, message }] }],
  } as Rules,
});

const platform = ["react", "react-dom", "react/*", "@effect/atom-react"];
const ui = ["#ui/**"];
/** Whatever talks to the outside lives in `apps/`. */
const outside = ["node:*", "@effect/*", "!@effect/vitest", "effect/workers"];
const hostGlobals = [
  "Buffer",
  "WebSocket",
  "Worker",
  "XMLHttpRequest",
  "addEventListener",
  "caches",
  "console",
  "document",
  "fetch",
  "indexedDB",
  "localStorage",
  "location",
  "navigator",
  "postMessage",
  "process",
  "removeEventListener",
  "self",
  "sessionStorage",
  "setInterval",
  "setTimeout",
  "window",
];
const cloud = ["alchemy", "alchemy/**", "@alchemy.run/**", "cloudflare:*"];

export default defineConfig({
  extends: [core, react, vitest, recommended],
  ignorePatterns: [
    ...(core.ignorePatterns ?? []),
    ".agents/**",
    "tools/effect-traits/**",
  ],
  jsPlugins: ["./tools/boundaries.ts", "./tools/effect-traits/effect.ts"],
  options: { typeAware: true },
  overrides: [
    fence(
      ["packages/catalog/{src,test}/**"],
      [
        ...platform,
        ...cloud,
        ...outside,
        "@guide/**",
        "#*",
        "**/ui/**",
        "**/server/**",
      ],
      "El catálogo es Effect Schema puro."
    ),
    fence(
      ["packages/planner/{src,test}/**"],
      [...platform, ...cloud, ...outside, "@guide/**", "#*", "!#catalog"],
      "El motor es TypeScript puro: solo catálogo y effect."
    ),
    fence(
      ["packages/progress/{src,test}/**"],
      [
        ...platform,
        ...outside,
        "alchemy",
        "alchemy/*",
        "@alchemy.run/*",
        "!@alchemy.run/domain",
        "@alchemy.run/domain/*",
        "!@alchemy.run/domain/Story",
        "cloudflare:*",
        "#server*",
        ...ui,
        "#planner",
        "#planner/*",
        "#account",
        "#api",
        "#data/*",
        "@guide/**",
      ],
      "El dominio no sabe dónde se aloja ni quién lo muestra."
    ),
    fence(
      ["apps/guide/{data,test/data}/**"],
      [...platform, ...cloud, "@guide/**", "#*", "!#catalog"],
      "Los datos solo dependen del catálogo."
    ),
    fence(
      ["apps/guide/{src,test}/account/**"],
      [...platform, ...cloud, "@guide/**", "#*", "!#api"],
      "La cuenta la comparten servidor e interfaz: solo effect y los ids del jugador."
    ),
    fence(
      ["apps/guide/{src,test}/server/**"],
      [...platform, ...ui, "@guide/**"],
      "El servidor no conoce la interfaz."
    ),
    fence(
      ["apps/guide/src/ui/**"],
      [
        ...cloud,
        "#server*",
        "#domain",
        "#planner",
        "!#planner/schema",
        "@guide/**",
        "#data/*",
      ],
      "La interfaz llega al servidor solo por la Api y al motor por lib/planning."
    ),
    fence(
      ["apps/guide/src/ui/lib/planning/**"],
      [
        ...platform,
        ...cloud,
        ...ui,
        "#server*",
        "#domain",
        "#api",
        "#account",
        "@guide/**",
        "#data/*",
      ],
      "El cliente del planner solo conoce el catálogo y el motor."
    ),
    {
      // Their tsconfig has no DOM or Node types either.
      files: ["packages/*/{src,test}/**"],
      rules: {
        "no-restricted-globals": [
          "error",
          ...hostGlobals.map((name) => ({
            message: "Las fronteras con el mundo real viven en apps/.",
            name,
          })),
        ],
      },
    },
    ...traitExemptions,
    {
      // The search is a hot loop over native arrays: plain TypeScript by design.
      files: ["packages/planner/{src,test}/**"],
      rules: {
        "effect/prefer-effect-array-helpers": "off",
        "effecttsgo/prefer-effect-array": "off",
      },
    },
    {
      // Playwright names its files .spec.ts.
      files: ["apps/guide/e2e/**"],
      plugins: ["vitest"],
      rules: { "vitest/consistent-test-filename": "off" },
    },
    {
      // Tool configuration is plain Node code, not Effect code.
      files: ["*.config.ts"],
      rules: {
        "effecttsgo/prefer-effect-array": "off",
        "typescript/no-unsafe-type-assertion": "off",
      },
    },
  ],
  rules: {
    ...traitRules,
    "guide/boundaries": "error",
    "guide/layout": "error",
    // The UI follows bulletproof-react: shared, then features, then app. That
    // includes direct imports, so there the trait `import-folders-through-barrels`
    // does not apply: barrels hide who imports what and slow Vite down.
    "guide/ui-layers": "error",
    "guide/ui-names": "error",
    // Atom, http and rpc are marked unstable. We chose them and pin 4.2.2.
    "effecttsgo/unstable-api-usage": "off",
    // Traits asks for one index.ts per folder.
    "oxc/no-barrel-file": "off",
    // Effect.gen(function* () {}) has no name to give.
    "func-names": "off",
    // Mistakes Effect's Array.map(items, f) for a native call with thisArg.
    "unicorn/no-array-method-this-argument": "off",
    // Domain keeps a command with its events and rejections in one file.
    "max-classes-per-file": "off",
    // A schema and its type share a name; the compiler reports real clashes.
    "no-redeclare": "off",
    // Domain names files after their block: Profile.aggregate.ts.
    "unicorn/filename-case": "off",
  },
});
