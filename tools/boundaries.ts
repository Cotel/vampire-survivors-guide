import path from "node:path";

import type { Plugin } from "@oxlint/plugins";

import { eachImport } from "./imports.ts";
import { uiLayers, uiNames } from "./ui-layers.ts";

const isTest = (file: string) =>
  /^(?:apps|packages)\/[^/]+\/test\//u.test(file);

/** A test keeps the limits of the folder it mirrors: `test/ui` those of `src/ui`. */
const areaOf = (file: string) =>
  /^(?:packages\/[^/]+|apps\/guide\/(?:account|data|server|ui(?:\/(?:features\/[^/]+|lib\/planning|[^/]+))?))\//u.exec(
    file.replace(/(?<=^(?:apps|packages)\/[^/]+\/)(?:src|test)\//u, "")
  )?.[0];

const plugin: Plugin = {
  meta: { name: "guide" },
  rules: {
    layout: {
      create(context) {
        const file = path.relative(context.cwd, context.filename);

        return {
          Program(node) {
            if (/[A-Z]/u.test(path.dirname(file))) {
              context.report({ node, message: "Folder names are lowercase." });
            }

            if (/\.test\.tsx?$/u.test(file) && !isTest(file)) {
              context.report({
                node,
                message: "Tests live in test/, which mirrors src/.",
              });
            }
          },
        };
      },
    },
    boundaries: {
      create(context) {
        const file = path.relative(context.cwd, context.filename);
        const area = areaOf(file);

        return eachImport((node, source) => {
          if (area === undefined || source?.startsWith(".") !== true) {
            return;
          }

          const target = path.relative(
            context.cwd,
            path.resolve(path.dirname(context.filename), source)
          );

          if (area !== areaOf(target)) {
            context.report({
              node,
              message: "Use the public alias to cross a module boundary.",
            });
          }

          if (isTest(target) && !isTest(file)) {
            context.report({
              node,
              message: "Code must not import its tests.",
            });
          }
        });
      },
    },
    "ui-layers": uiLayers,
    "ui-names": uiNames,
  },
};

export default plugin;
