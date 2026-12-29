import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const repoRoot = join(import.meta.dir, "../../..");
const coreDir = join(repoRoot, "packages/chat-core");
const chatDir = join(repoRoot, "packages/chat");
const coreStylesPath = join(coreDir, "styles.css");
const chatStylesPath = join(chatDir, "styles.css");

const PALETTE_VAR = /^--kb-(?:white|black|(?:gray|blue|red|amber|green|teal)-\d+)$/;
const RAW_COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab)\s*\(/g;

type TokenNode = { $value: string } | { [key: string]: TokenNode };

function collectTokenVars(tree: Record<string, unknown>, prefix: string[] = []): Set<string> {
  const vars = new Set<string>();
  for (const [key, value] of Object.entries(tree)) {
    if (key.startsWith("$") || typeof value !== "object" || value === null) continue;
    const path = [...prefix, key];
    if ("$value" in value) {
      vars.add(`--kb-${path.join("-")}`);
    } else {
      for (const name of collectTokenVars(value as Record<string, unknown>, path)) {
        vars.add(name);
      }
    }
  }
  return vars;
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function splitSelectorList(group: string): string[] {
  const parts: string[] = [];
  let parenDepth = 0;
  let bracketDepth = 0;
  let buf = "";

  for (const ch of group) {
    if (ch === "(") parenDepth++;
    else if (ch === ")") parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === "[") bracketDepth++;
    else if (ch === "]") bracketDepth = Math.max(0, bracketDepth - 1);

    if (ch === "," && parenDepth === 0 && bracketDepth === 0) {
      const trimmed = buf.trim();
      if (trimmed) parts.push(trimmed);
      buf = "";
    } else {
      buf += ch;
    }
  }

  const trimmed = buf.trim();
  if (trimmed) parts.push(trimmed);
  return parts;
}

function extractTopLevelSelectors(css: string): string[] {
  const cleaned = stripComments(css);
  const selectors: string[] = [];
  let depth = 0;
  let inKeyframes = false;
  let keyframesDepth = 0;
  let buf = "";

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === "{") {
      const header = buf.trim();
      buf = "";
      depth++;
      if (header.startsWith("@keyframes")) {
        inKeyframes = true;
        keyframesDepth = depth;
      } else if (!inKeyframes && !header.startsWith("@") && header.length > 0) {
        selectors.push(header);
      }
    } else if (ch === "}") {
      if (inKeyframes && depth === keyframesDepth) {
        inKeyframes = false;
      }
      depth = Math.max(0, depth - 1);
      buf = "";
    } else if (ch === ";") {
      buf = "";
    } else {
      buf += ch;
    }
  }

  return selectors.flatMap(splitSelectorList);
}

function extractMediaBlock(css: string, query: string): string {
  const cleaned = stripComments(css);
  const start = cleaned.indexOf(query);
  if (start === -1) return "";
  const open = cleaned.indexOf("{", start);
  if (open === -1) return "";
  let depth = 0;
  for (let i = open; i < cleaned.length; i++) {
    if (cleaned[i] === "{") depth++;
    else if (cleaned[i] === "}") {
      depth--;
      if (depth === 0) return cleaned.slice(open + 1, i);
    }
  }
  return "";
}

describe("@kb.ui/chat-core/styles.css contract", () => {
  test("references only real semantic @kb.ui/tokens variables and zero raw colors", async () => {
    const [css, tokensRaw] = await Promise.all([
      readFile(coreStylesPath, "utf8"),
      readFile(join(repoRoot, "packages/tokens/tokens.json"), "utf8"),
    ]);
    const knownTokens = collectTokenVars(JSON.parse(tokensRaw) as Record<string, TokenNode>);
    const cleaned = stripComments(css);

    const referencedVars = [...cleaned.matchAll(/var\(\s*(--[a-z0-9-]+)\b/g)].map(
      (m) => m[1] ?? "",
    );
    expect(referencedVars.length).toBeGreaterThan(0);

    const adapterRulerVars = new Set(["--kb-chat-covered", "--kb-chat-current"]);
    const unknownVars = referencedVars.filter(
      (v) => !knownTokens.has(v) && !adapterRulerVars.has(v),
    );
    expect(unknownVars).toEqual([]);

    const paletteVars = referencedVars.filter((v) => PALETTE_VAR.test(v));
    expect(paletteVars).toEqual([]);

    const rawColors = [...cleaned.matchAll(RAW_COLOR)].map((m) => m[0]);
    expect(rawColors).toEqual([]);

    // Layout-limit and motion :where(:root) --kb-chat-* tokens belong to KBW-045.
    expect(cleaned).not.toContain(":where(:root)");
    expect(cleaned).not.toMatch(/--kb-chat-[a-z0-9-]+\s*:/);
  });

  test("contains zero global resets, zero @kb.ui/react selectors, and zero @import directives", async () => {
    const css = stripComments(await readFile(coreStylesPath, "utf8"));
    expect(css).not.toMatch(/@import\b/);

    const selectors = extractTopLevelSelectors(css);
    expect(selectors.length).toBeGreaterThan(0);

    for (const selector of selectors) {
      expect(selector).toMatch(/^\.kb-chat(?:$|[-\s.:[\]>+~])/);
      const kbClasses = [...selector.matchAll(/\.kb-[a-z0-9-]+/g)].map((m) => m[0]);
      for (const cls of kbClasses) {
        expect(cls).toMatch(/^\.kb-chat(?:$|-)/);
      }
    }
  });

  test("covers all required semantic data-* state attributes and values", async () => {
    const css = stripComments(await readFile(coreStylesPath, "utf8"));
    const requiredStates: Record<string, string[]> = {
      "data-drift": ["current", "drifted", "unknown"],
      "data-freshness": ["fresh", "stale", "unknown"],
      "data-outcome": ["passed", "failed", "running", "unknown"],
      "data-receipt": [
        "unconfirmed",
        "received",
        "applied",
        "conflict",
        "rejected",
        "failed",
        "superseded",
      ],
      "data-layout": ["wide", "narrow"],
      "data-scope": ["task", "repo", "personal"],
      "data-role": ["question", "answer", "other"],
      "data-touch": ["true"],
    };

    for (const [attr, values] of Object.entries(requiredStates)) {
      for (const value of values) {
        expect(css).toContain(`[${attr}="${value}"]`);
      }
    }

    // Settled receipts keep a plain border even after drift (docs/chat/parts.md).
    const driftedBorderPos = css.indexOf('.kb-chat-review[data-drift="drifted"]');
    const unknownBorderPos = css.indexOf('.kb-chat-review[data-drift="unknown"]');
    for (const settled of ["applied", "rejected", "superseded"]) {
      const settledPos = css.indexOf(`.kb-chat-review[data-receipt="${settled}"]`);
      expect(settledPos).toBeGreaterThan(driftedBorderPos);
      expect(settledPos).toBeGreaterThan(unknownBorderPos);
    }

    // Ruler geometry consumes adapter position properties and applies card-state overrides.
    expect(css).toContain("var(--kb-chat-covered");
    expect(css).toContain("var(--kb-chat-current");
    expect(css).toContain('.kb-chat-review[data-outcome="running"] .kb-chat-ruler-bar');
    expect(css).toContain('.kb-chat-review[data-receipt="applied"] .kb-chat-ruler-bar');
    expect(css).toContain('.kb-chat-review[data-receipt="applied"] .kb-chat-ruler-gap');
    expect(css).toContain('.kb-chat-review[data-receipt="rejected"] .kb-chat-ruler-bar');
    expect(css).toContain('.kb-chat-review[data-receipt="superseded"] .kb-chat-ruler-bar');

    // Two-column thread collapses below 43.5rem when an open pane narrows .kb-chat-main.
    const containerBlock = extractMediaBlock(css, "@container (min-width: 43.5rem)");
    expect(containerBlock).toContain('.kb-chat[data-layout="wide"] .kb-chat-thread');
    expect(containerBlock).toContain("grid-template-columns");

    // Running marks keep running style across freshness states; unconfirmed decisions sweep ruler.
    expect(css).toContain('.kb-chat-mark[data-freshness="stale"]:not([data-outcome="running"])');
    expect(css).toContain('.kb-chat-mark[data-freshness="unknown"]:not([data-outcome="running"])');
    expect(css).toContain(
      '.kb-chat-review:is([data-receipt="unconfirmed"], [data-receipt="received"]) .kb-chat-ruler-bar',
    );

    // Open evidence pane and its body are shrinkable and vertically scrollable within the chat.
    expect(css).toContain(".kb-chat-pane-body");
    expect(css).toMatch(/\.kb-chat-scroll,\s*\.kb-chat-pane-body\s*\{[^}]*overflow:\s*hidden auto/);

    // Narrow paste sheets keep the conversation visible above a half-height sheet.
    expect(css).toContain(
      '.kb-chat[data-layout="narrow"][data-pane="open"]:not([data-sheet="true"]) .kb-chat-main',
    );
    expect(css).toMatch(
      /\.kb-chat\[data-sheet="true"\]\s+\.kb-chat-pane\s*\{[^}]*max-height:\s*50%/,
    );
  });

  test("provides forced-colors and prefers-reduced-motion parity", async () => {
    const css = await readFile(coreStylesPath, "utf8");

    const forcedBlock = extractMediaBlock(css, "@media (forced-colors: active)");
    expect(forcedBlock.length).toBeGreaterThan(0);
    expect(forcedBlock).toContain("CanvasText");
    expect(forcedBlock).toContain(".kb-chat-ruler[data-tone] .kb-chat-ruler-bar");
    expect(forcedBlock).toContain(".kb-chat-review[data-receipt] .kb-chat-ruler-bar");
    expect(forcedBlock).toContain(".kb-chat-review[data-overdue] .kb-chat-ruler-bar");
    expect(forcedBlock).toContain("Highlight");
    expect(forcedBlock).toContain("Mark");
    expect(forcedBlock).toContain("forced-color-adjust: none");
    expect(forcedBlock).toMatch(/animation:\s*none|animation-duration:\s*0/);

    const reducedMotionBlock = extractMediaBlock(css, "@media (prefers-reduced-motion: reduce)");
    expect(reducedMotionBlock.length).toBeGreaterThan(0);
    expect(reducedMotionBlock).toMatch(/animation:\s*none|animation-duration:\s*0/);
    expect(reducedMotionBlock).toMatch(/transition:\s*none|transition-duration:\s*0/);
  });

  test("re-exports at @kb.ui/chat/styles.css and configures package exports without leaking into base packages", async () => {
    const [chatCss, corePkgRaw, chatPkgRaw, baseCss, reactPkgRaw] = await Promise.all([
      readFile(chatStylesPath, "utf8"),
      readFile(join(coreDir, "package.json"), "utf8"),
      readFile(join(chatDir, "package.json"), "utf8"),
      readFile(join(repoRoot, "packages/css/src/styles.css"), "utf8"),
      readFile(join(repoRoot, "packages/react/package.json"), "utf8"),
    ]);

    expect(stripComments(chatCss).trim()).toBe('@import "@kb.ui/chat-core/styles.css";');

    for (const raw of [corePkgRaw, chatPkgRaw]) {
      const pkg = JSON.parse(raw) as {
        exports?: Record<string, unknown>;
        files?: string[];
        sideEffects?: unknown;
      };
      expect(pkg.exports?.["./styles.css"]).toBe("./styles.css");
      expect(pkg.files).toContain("styles.css");
      expect(pkg.sideEffects).toEqual(raw === corePkgRaw ? ["*.css", "src/*.ts"] : ["*.css"]);
    }

    expect(baseCss).not.toContain("chat");
    expect(reactPkgRaw).not.toContain("chat-core");
    expect(reactPkgRaw).not.toContain("@kb.ui/chat");
  });
});
