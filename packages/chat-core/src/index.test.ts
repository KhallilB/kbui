import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import pkg from "../package.json";
import tsconfig from "../tsconfig.json";

const tsScanner = new Bun.Transpiler({ loader: "ts" });
const DOM_GLOBAL_PATTERN =
  /\b(?:window|document|HTMLElement|navigator|localStorage|sessionStorage|MutationObserver|ResizeObserver)\b/;

function stripCommentsAndQuotedStrings(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
}

test("@kb.ui/chat-core declares zero runtime dependencies", () => {
  expect(pkg.name).toBe("@kb.ui/chat-core");
  const manifest: {
    name: string;
    dependencies?: Record<string, string>;
    optionalDependencies?: Record<string, string>;
  } = pkg;
  expect(Object.keys({ ...manifest.dependencies, ...manifest.optionalDependencies })).toEqual([]);
});

test("@kb.ui/chat-core source and canary have zero React, DOM, or host imports", () => {
  const srcDir = import.meta.dir;
  const prodFiles = readdirSync(srcDir)
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
    .sort();
  expect(prodFiles.length).toBeGreaterThan(0);

  for (const file of prodFiles) {
    const source = readFileSync(resolve(srcDir, file), "utf8");
    const externalImports = tsScanner
      .scan(source)
      .imports.map((entry) => entry.path)
      .filter((specifier) => !specifier.startsWith("./") && !specifier.startsWith("../"));
    expect(externalImports).toEqual([]);
    expect(stripCommentsAndQuotedStrings(source)).not.toMatch(DOM_GLOBAL_PATTERN);
  }

  const canarySource = readFileSync(resolve(srcDir, "canary.test.ts"), "utf8");
  const canaryImports = tsScanner
    .scan(canarySource)
    .imports.map((entry) => entry.path)
    .sort();
  expect(canaryImports).toEqual(["./index", "bun:test"]);
  expect(stripCommentsAndQuotedStrings(canarySource)).not.toMatch(DOM_GLOBAL_PATTERN);

  const libs: readonly string[] = tsconfig.compilerOptions.lib ?? [];
  expect(libs.some((lib) => /^dom\b/i.test(lib))).toBe(false);
});

test("@kb.ui/chat-core built dist/index.js exports working runtime functions", async () => {
  const distPath = resolve(import.meta.dir, "../dist/index.js");
  if (!existsSync(distPath)) return;
  const mod = (await import(distPath)) as Record<string, unknown>;
  for (const name of [
    "assessEvidence",
    "compareReviews",
    "reviewActions",
    "summarizeReturn",
    "createDecisionCommand",
    "submitDecisionCommand",
    "reconcilePendingDecisions",
    "createDraftController",
    "createReceiptController",
    "createRunController",
    "groupInbox",
    "isLongPaste",
    "menuAt",
    "menuMatches",
    "pickMenu",
    "sizeOf",
    "createEventReducerState",
    "getStreamState",
    "reduceEvent",
    "applyHistoricalPage",
    "signalGapTimeout",
    "reconcileSnapshot",
    "getActionPause",
    "isActionPaused",
    "listPausedReconciliations",
  ]) {
    expect(typeof mod[name]).toBe("function");
  }
});
