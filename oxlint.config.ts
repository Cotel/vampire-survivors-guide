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
const ui = [
  "#runs",
  "#profile",
  "#progress",
  "#import",
  "#components",
  "#navigation",
  "#connection",
  "#state",
];
const cloud = ["alchemy", "alchemy/*", "@alchemy.run/*", "cloudflare:*"];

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
      ["packages/contracts/src/**"],
      [...platform, ...cloud, "@guide/*", "#*", "**/ui/**", "**/server/**"],
      "Los contratos son Effect Schema puro."
    ),
    fence(
      ["packages/planner/src/**"],
      [...platform, ...cloud, "@guide/*", "#*", "!#contracts"],
      "El motor es TypeScript puro: solo contratos y effect."
    ),
    fence(
      ["apps/guide/src/domain/**"],
      [
        ...platform,
        "alchemy",
        "alchemy/*",
        "@alchemy.run/cloudflare",
        "#server*",
        ...ui,
        "#planner",
        "#api",
        "#data/*",
        "@guide/*",
      ],
      "El dominio no sabe dónde se aloja ni quién lo muestra."
    ),
    fence(
      ["apps/guide/data/**"],
      [...platform, ...cloud, "@guide/*", "#*", "!#contracts"],
      "Los datos solo dependen de contratos."
    ),
    fence(
      ["apps/guide/src/server/**"],
      [...platform, ...ui, "@guide/*"],
      "El servidor no conoce la interfaz."
    ),
    fence(
      ["apps/guide/src/ui/**"],
      [...cloud, "#server*", "#domain", "@guide/*", "#data/*"],
      "La interfaz llega al servidor solo por la Api."
    ),
    ...traitExemptions,
    {
      // The search is a hot loop over native arrays: plain TypeScript by design.
      files: ["packages/planner/src/**"],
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
