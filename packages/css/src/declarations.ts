import { parse } from "postcss";
import valueParser from "postcss-value-parser";

export function walkValues(
  css: string,
  visit: (property: string, node: valueParser.Node) => undefined | false,
  onProperty?: (prop: string) => void,
) {
  parse(css).walkDecls(({ prop, value }) => {
    onProperty?.(prop);
    valueParser(value).walk((node) => {
      if (node.type === "function" && node.value.toLowerCase() === "url") return false;
      return visit(prop, node);
    });
  });
}

export function tokenUsage(css: string) {
  const declarations = new Set<string>();
  const references: string[] = [];
  walkValues(
    css,
    (_, node) => {
      if (node.type === "word" && node.value.startsWith("--kb-")) references.push(node.value);
    },
    (prop) => {
      if (prop.startsWith("--kb-")) declarations.add(prop);
    },
  );
  return { declarations, references };
}
