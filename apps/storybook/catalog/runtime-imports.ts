import { packages } from "@babel/standalone";

export function runtimeImports(source: string): string[] {
  const ast = packages.parser.parse(source, {
    sourceType: "module",
    plugins: ["typescript", "jsx"],
    createImportExpressions: true,
  });
  const ids: string[] = [];
  packages.types.traverseFast(ast, (node) => {
    if (node.type === "ImportExpression") {
      if (node.source.type === "StringLiteral") ids.push(node.source.value);
    } else if (node.type === "ImportDeclaration") {
      if (node.importKind === "type") return;
      if (
        node.specifiers.length &&
        node.specifiers.every((s) => s.type === "ImportSpecifier" && s.importKind === "type")
      )
        return;
      ids.push(node.source.value);
    } else if (node.type === "ExportNamedDeclaration" || node.type === "ExportAllDeclaration") {
      if (!node.source || node.exportKind === "type") return;
      if (
        node.type === "ExportNamedDeclaration" &&
        node.specifiers.length &&
        node.specifiers.every((s) => s.type === "ExportSpecifier" && s.exportKind === "type")
      )
        return;
      ids.push(node.source.value);
    }
  });
  return ids;
}
