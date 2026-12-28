import type { ESTree, VisitorWithHooks } from "@oxlint/plugins";

/** Null when the path of an `import()` is only known when it runs. */
type Source = string | null;

const sourceOf = (node: ESTree.Expression): Source => {
  if (node.type === "Literal") {
    return typeof node.value === "string" ? node.value : null;
  }

  const [text, another] = node.type === "TemplateLiteral" ? node.quasis : [];

  return text !== undefined && another === undefined ? text.value.cooked : null;
};

/** Every way a file can name another one: import, re-export, `import()` and types. */
export const eachImport = (
  visit: (node: ESTree.Node, source: Source) => void
): VisitorWithHooks => ({
  ExportAllDeclaration(node) {
    visit(node, node.source.value);
  },
  ExportNamedDeclaration(node) {
    if (node.source) {
      visit(node, node.source.value);
    }
  },
  ImportDeclaration(node) {
    visit(node, node.source.value);
  },
  ImportExpression(node) {
    visit(node, sourceOf(node.source));
  },
  TSImportType(node) {
    visit(node, node.source.value);
  },
});
