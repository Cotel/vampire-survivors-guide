import path from "node:path";

import type { ESTree, Plugin } from "@oxlint/plugins";

const isTest = (file: string) =>
  /^(?:apps|packages)\/[^/]+\/test\//u.test(file);

/** A test keeps the limits of the folder it mirrors: `test/ui` those of `src/ui`. */
const areaOf = (file: string) =>
  /^(?:packages\/[^/]+|apps\/guide\/(?:data|server|ui(?:\/(?:features\/[^/]+|lib\/planning))?))\//u.exec(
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

        const check = (node: ESTree.Node, source: string) => {
          if (area === undefined || !source.startsWith(".")) {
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
        };

        return {
          ImportDeclaration(node) {
            check(node, node.source.value);
          },
          ExportNamedDeclaration(node) {
            if (node.source) {
              check(node, node.source.value);
            }
          },
          ExportAllDeclaration(node) {
            check(node, node.source.value);
          },
          ImportExpression(node) {
            if (
              node.source.type === "Literal" &&
              typeof node.source.value === "string"
            ) {
              check(node, node.source.value);
            }
          },
        };
      },
    },
  },
};

export default plugin;
