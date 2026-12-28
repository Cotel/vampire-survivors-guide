import path from "node:path";

import type { ESTree, Plugin } from "@oxlint/plugins";

const areaOf = (file: string) =>
  /^(?:packages\/(?:contracts|planner)\/src|apps\/guide\/(?:data|src\/(?:domain|server|ui(?:\/(?:features\/[^/]+|planning))?)))\//u.exec(
    file
  )?.[0];

const plugin: Plugin = {
  meta: { name: "guide" },
  rules: {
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
