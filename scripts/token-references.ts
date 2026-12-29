import { readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { tokenUsage } from "../packages/css/src/declarations";
import { buildTokens, type TokenTree } from "../packages/tokens/src/build";

export const RUNTIME_KB_VARS: ReadonlySet<string> = new Set([
  "--kb-depth-lift-scale",
  "--kb-panel-size",
  "--kb-surface-depth-motion",
  "--kb-surface-depth-flush-shadow",
  "--kb-surface-depth-raised-shadow",
  "--kb-surface-depth-recessed-shadow",
  "--kb-surface-depth-field-shadow",
  "--kb-surface-lift",
  "--kb-surface-transition-duration",
  "--kb-surface-transition-easing",
  "--kb-switch-off-color",
  "--kb-switch-on-color",
]);

export function extractKbTokenReferences(css: string): string[] {
  return tokenUsage(css).references;
}

export function findUndefinedKbTokenReferences(
  css: string,
  definedTokens: ReadonlySet<string>,
  allowedRuntimeVars: ReadonlySet<string> = RUNTIME_KB_VARS,
): string[] {
  const { declarations: localDecls, references } = tokenUsage(css);
  const missing = new Set<string>();
  for (const ref of references) {
    if (!definedTokens.has(ref) && !allowedRuntimeVars.has(ref) && !localDecls.has(ref)) {
      missing.add(ref);
    }
  }
  return [...missing];
}

export async function checkRepositoryCssTokenReferences(rootDir = process.cwd()): Promise<{
  filesChecked: string[];
  violations: Array<{ file: string; undefinedTokens: string[] }>;
}> {
  const rawTokens = JSON.parse(
    await readFile(join(rootDir, "packages/tokens/tokens.json"), "utf8"),
  ) as TokenTree;
  const { css: tokenCss } = buildTokens(rawTokens);
  const definedTokens = tokenUsage(tokenCss).declarations;
  const ownedDirs = [
    join(rootDir, "packages/css/src/components"),
    join(rootDir, "apps/storybook/site"),
    join(rootDir, "apps/storybook/recipes"),
    join(rootDir, "apps/storybook/.storybook"),
  ];
  const cssPaths = [join(rootDir, "packages/css/src/reset.css")];
  const css = new Bun.Glob("**/*.css");
  for (const dir of ownedDirs) {
    cssPaths.push(...css.scanSync({ cwd: dir, absolute: true, dot: true, onlyFiles: true }));
  }

  const filesChecked: string[] = [];
  const violations: Array<{ file: string; undefinedTokens: string[] }> = [];

  for (const absPath of cssPaths.sort()) {
    const relPath = relative(rootDir, absPath).replaceAll("\\", "/");
    filesChecked.push(relPath);
    const content = await readFile(absPath, "utf8");
    const undefinedTokens = findUndefinedKbTokenReferences(content, definedTokens, RUNTIME_KB_VARS);
    if (undefinedTokens.length > 0) {
      violations.push({ file: relPath, undefinedTokens });
    }
  }

  return { filesChecked, violations };
}
