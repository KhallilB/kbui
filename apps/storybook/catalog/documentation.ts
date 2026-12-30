import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Lexer, walkTokens } from "marked";
import { babelParseFile } from "storybook/internal/csf-tools";

export function extractDocumentationExamples(markdown: string): string[] {
  const examples: string[] = [];
  walkTokens(Lexer.lex(markdown), (block) => {
    if (block.type !== "code" || block.lang?.split(/\s/)[0] !== "tsx") return;
    const code = `${block.text}\n`;
    if (!/\bimport\b/.test(code) || !/\bexport\b/.test(code)) return;
    const body = babelParseFile({ code }).ast.program.body;
    if (
      body.some((node) => node.type === "ImportDeclaration") &&
      body.some(
        (node) =>
          node.type === "ExportNamedDeclaration" || node.type === "ExportDefaultDeclaration",
      )
    )
      examples.push(code);
  });
  return examples;
}

export function loadDocumentationExamples(root: string, changed?: string[]) {
  const required = new Set([
    "README.md",
    "docs/guides/using-kbui.md",
    "docs/guides/restyling.md",
    "docs/guides/layout.md",
    "docs/guides/motion.md",
    "docs/guides/typography.md",
    "apps/storybook/docs/Introduction.mdx",
    "packages/react/README.md",
    ...readdirSync(join(root, "packages/react/docs/components"))
      .filter((name) => name.endsWith(".md"))
      .sort()
      .map((name) => `packages/react/docs/components/${name}`),
    "docs/guides/media-and-identity.md",
    "docs/guides/copyable-content.md",
    "docs/guides/number-fields.md",
    "docs/guides/file-inputs.md",
    "docs/guides/forms-and-overlays.md",
    "docs/guides/loading-and-feedback.md",
    "docs/guides/structured-data.md",
  ]);
  const paths = new Set(required);
  for (const dir of ["docs/guides", "apps/storybook/docs"]) {
    for (const file of readdirSync(join(root, dir), { recursive: true, encoding: "utf8" }).sort()) {
      if (/\.mdx?$/i.test(file)) paths.add(`${dir}/${file.replaceAll("\\", "/")}`);
    }
  }
  const selected = changed ? changed.filter((path) => paths.has(path)) : [...paths];
  return selected.flatMap((path) => {
    const examples = extractDocumentationExamples(readFileSync(join(root, path), "utf8"));
    if (!examples.length && required.has(path))
      throw new Error(`Missing complete React example in ${path}`);
    return examples.map((code, index) => ({
      id: `documentation-${path.replaceAll(/[^a-z0-9]/gi, "-")}-${index}`,
      code,
      snippet: code,
    }));
  });
}
