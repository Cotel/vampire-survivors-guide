import path from "node:path";

import type { ESTree, Rule } from "@oxlint/plugins";

import manifest from "../apps/guide/package.json" with { type: "json" };
import { eachImport } from "./imports.ts";

const app = "apps/guide";

/** What a file of the UI, or the test that mirrors it, is inside `ui/`. */
const insideUi = (file: string): string | undefined =>
  /^apps\/guide\/(?:src|test)\/ui\/(?<inside>.+)$/u.exec(file)?.groups?.inside;

type Layer =
  | { readonly name: "shared" }
  | { readonly name: "feature"; readonly feature: string }
  | { readonly name: "app" };

/** Whatever is not `app` or a feature is shared, so a new folder starts out strict. */
const layerOf = (inside: string): Layer => {
  const [top, feature] = inside.split("/");

  if (top === "app") {
    return { name: "app" };
  }

  return top === "features"
    ? { feature: feature ?? "", name: "feature" }
    : { name: "shared" };
};

/** Reads the aliases from the manifest: one added later cannot hide a file. */
const resolveAlias = (source: string): string | undefined => {
  for (const [alias, target] of Object.entries(manifest.imports)) {
    const [start = "", end] = alias.split("*");

    if (end === undefined ? source === alias : source.startsWith(start)) {
      return path.join(app, target.replace("*", source.slice(start.length)));
    }
  }

  return undefined;
};

const resolve = (file: string, source: string): string | undefined => {
  if (source.startsWith(".")) {
    return path.join(path.dirname(file), source);
  }

  // Vite serves the app's folder as the root.
  return source.startsWith("/") ? path.join(app, source) : resolveAlias(source);
};

const problemOf = (from: Layer, to: Layer): string | undefined => {
  if (from.name === "shared" && to.name !== "shared") {
    return "Shared UI code must not import features or app.";
  }

  if (from.name === "feature" && to.name === "app") {
    return "A feature must not import app.";
  }

  return from.name === "feature" &&
    to.name === "feature" &&
    from.feature !== to.feature
    ? "A feature must not import another one: compose them in app."
    : undefined;
};

/** `no-restricted-imports` only sees the paths written as a plain string. */
const isHidden = (node: ESTree.Node): boolean =>
  node.type === "TSImportType" ||
  (node.type === "ImportExpression" && node.source.type !== "Literal");

/** Code flows one way: shared, then features, then app. */
export const uiLayers: Rule = {
  create(context) {
    const file = path.relative(context.cwd, context.filename);
    const inside = insideUi(file);

    if (inside === undefined) {
      return {};
    }

    const layer = layerOf(inside);

    return {
      ...eachImport((node, source) => {
        if (source === null || isHidden(node)) {
          context.report({
            message:
              'Write import("path") with a plain string, or `import type`: the lint cannot check the rest.',
            node,
          });

          return;
        }

        const target = insideUi(resolve(file, source) ?? "");
        const message =
          target === undefined ? undefined : problemOf(layer, layerOf(target));

        if (message !== undefined) {
          context.report({ message, node });
        }
      }),
      MemberExpression(node) {
        if (
          node.object.type === "MetaProperty" &&
          node.property.type === "Identifier" &&
          node.property.name === "glob"
        ) {
          context.report({
            message:
              "Import each file by its path instead of import.meta.glob.",
            node,
          });
        }
      },
    };
  },
};

const kebabCasePath =
  /^(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+)+$/u;

/** Files and folders in kebab-case, and no barrels. */
export const uiNames: Rule = {
  create(context) {
    const inside = insideUi(path.relative(context.cwd, context.filename));

    if (inside === undefined) {
      return {};
    }

    return {
      Program(node) {
        if (!kebabCasePath.test(inside)) {
          context.report({
            message: "Files and folders of the UI are named in kebab-case.",
            node,
          });
        }

        if (/^index\.tsx?$/u.test(path.basename(inside))) {
          context.report({
            message: "The UI has no index files: import each file directly.",
            node,
          });
        }
      },
    };
  },
};
