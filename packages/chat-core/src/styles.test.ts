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

function collectTokenValues(
  tree: Record<string, unknown>,
  prefix: string[] = [],
): Map<string, string> {
  const vars = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    if (key.startsWith("$") || typeof value !== "object" || value === null) continue;
    const path = [...prefix, key];
    if ("$value" in value && typeof (value as { $value: unknown }).$value === "string") {
      vars.set(`--kb-${path.join("-")}`, (value as { $value: string }).$value);
    } else {
      for (const [name, val] of collectTokenValues(value as Record<string, unknown>, path)) {
        vars.set(name, val);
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

type ExtractedSelector = { selector: string; atRules: string[] };

function extractSelectors(css: string): ExtractedSelector[] {
  const cleaned = stripComments(css);
  const results: ExtractedSelector[] = [];
  const atStack: { depth: number; header: string }[] = [];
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
      } else if (header.startsWith("@")) {
        atStack.push({ depth, header });
      } else if (!inKeyframes && header.length > 0) {
        const atRules = atStack.map((a) => a.header);
        for (const selector of splitSelectorList(header)) {
          results.push({ selector, atRules });
        }
      }
    } else if (ch === "}") {
      if (inKeyframes && depth === keyframesDepth) {
        inKeyframes = false;
      }
      if (atStack.length > 0 && atStack.at(-1)?.depth === depth) {
        atStack.pop();
      }
      depth = Math.max(0, depth - 1);
      buf = "";
    } else if (ch === ";") {
      buf = "";
    } else {
      buf += ch;
    }
  }

  return results;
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

function extractRuleBodies(css: string, targetSelector: string, topLevelOnly = false): string[] {
  const cleaned = stripComments(css);
  const bodies: string[] = [];
  let depth = 0;
  let buf = "";

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === "{") {
      const header = buf.trim();
      buf = "";
      const ruleDepth = depth;
      depth++;

      const selectors = header.startsWith("@") ? [] : splitSelectorList(header);
      const matches = selectors.includes(targetSelector);
      if (matches && (!topLevelOnly || ruleDepth === 0)) {
        const bodyStart = i + 1;
        let innerDepth = 1;
        let j = bodyStart;
        for (; j < cleaned.length; j++) {
          if (cleaned[j] === "{") innerDepth++;
          else if (cleaned[j] === "}") {
            innerDepth--;
            if (innerDepth === 0) break;
          }
        }
        bodies.push(cleaned.slice(bodyStart, j));
        i = j;
        depth--;
      }
    } else if (ch === "}") {
      depth = Math.max(0, depth - 1);
      buf = "";
    } else if (ch === ";") {
      buf = "";
    } else {
      buf += ch;
    }
  }

  return bodies;
}

function parseCustomProperties(block: string): Map<string, string> {
  const props = new Map<string, string>();
  for (const match of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    const name = match[1]?.trim();
    const value = match[2]?.trim();
    if (name && value) props.set(name, value);
  }
  return props;
}

function resolveTokenValue(value: string, tokenValues: Map<string, string>): string {
  const match = value.match(/^var\(\s*(--[a-z0-9-]+)\s*\)$/);
  if (!match?.[1]) return value;
  return tokenValues.get(match[1]) ?? value;
}

function parseDurationMs(value: string): number {
  if (value === "0") return 0;
  const ms = value.match(/^(\d+(?:\.\d+)?)ms$/);
  if (ms?.[1]) return Number(ms[1]);
  const s = value.match(/^(\d+(?:\.\d+)?)s$/);
  if (s?.[1]) return Number(s[1]) * 1000;
  return Number.NaN;
}

describe("@kb.ui/chat-core/styles.css contract", () => {
  test("references only real semantic @kb.ui/tokens variables and zero raw colors", async () => {
    const [css, tokensRaw] = await Promise.all([
      readFile(coreStylesPath, "utf8"),
      readFile(join(repoRoot, "packages/tokens/tokens.json"), "utf8"),
    ]);
    const tokenValues = collectTokenValues(JSON.parse(tokensRaw) as Record<string, TokenNode>);
    const cleaned = stripComments(css);

    const declaredChatVars = new Set<string>();
    for (const body of extractRuleBodies(cleaned, ":where(:root)", true)) {
      for (const name of parseCustomProperties(body).keys()) {
        if (name.startsWith("--kb-chat-")) declaredChatVars.add(name);
      }
    }

    const referencedVars = [...cleaned.matchAll(/var\(\s*(--[a-z0-9-]+)\b/g)].map(
      (m) => m[1] ?? "",
    );
    expect(referencedVars.length).toBeGreaterThan(0);

    const adapterRulerVars = new Set(["--kb-chat-covered", "--kb-chat-current"]);
    const unknownVars = referencedVars.filter(
      (v) => !tokenValues.has(v) && !adapterRulerVars.has(v) && !declaredChatVars.has(v),
    );
    expect(unknownVars).toEqual([]);

    const paletteVars = referencedVars.filter((v) => PALETTE_VAR.test(v));
    expect(paletteVars).toEqual([]);

    const rawColors = [...cleaned.matchAll(RAW_COLOR)].map((m) => m[0]);
    expect(rawColors).toEqual([]);
  });

  test("contains zero global resets, zero @kb.ui/react selectors, and zero @import directives", async () => {
    const css = stripComments(await readFile(coreStylesPath, "utf8"));
    expect(css).not.toMatch(/@import\b/);
    expect(css).not.toContain('data-motion="reduced"');

    const selectors = extractSelectors(css);
    expect(selectors.length).toBeGreaterThan(0);

    const motionOverrideMedia = new Set([
      "@media (prefers-reduced-motion: reduce)",
      "@media (forced-colors: active)",
    ]);

    for (const { selector, atRules } of selectors) {
      if (selector === ":where(:root)" && atRules.length === 0) continue;
      if (
        selector === ":root" &&
        atRules.length === 1 &&
        motionOverrideMedia.has(atRules[0] ?? "")
      ) {
        continue;
      }
      expect(selector).toMatch(/^(?:\.kb-chat|:where\(\.kb-chat)(?:$|[-\s.:[\]>+~()])/);
      const kbClasses = [...selector.matchAll(/\.kb-[a-z0-9-]+/g)].map((m) => m[0]);
      for (const cls of kbClasses) {
        expect(cls).toMatch(/^\.kb-chat(?:$|-)/);
      }
    }
  });

  test("declares layout-limit and motion tokens in :where(:root) and makes .kb-chat a size container", async () => {
    const [css, tokensRaw] = await Promise.all([
      readFile(coreStylesPath, "utf8"),
      readFile(join(repoRoot, "packages/tokens/tokens.json"), "utf8"),
    ]);
    const tokenValues = collectTokenValues(JSON.parse(tokensRaw) as Record<string, TokenNode>);
    const cleaned = stripComments(css);

    const rootBodies = extractRuleBodies(cleaned, ":where(:root)", true);
    expect(rootBodies.length).toBe(1);
    expect(extractRuleBodies(cleaned, ":root", true)).toEqual([]);
    const defaults = parseCustomProperties(rootBodies[0] ?? "");

    const expectedLayout: Record<string, string> = {
      "--kb-chat-breadth": "58rem",
      "--kb-chat-answer": "30rem",
      "--kb-chat-measure": "33rem",
      "--kb-chat-most": "50cqh",
      "--kb-chat-gutter": "var(--kb-space-6)",
      "--kb-chat-pane-min": "20rem",
    };
    for (const [name, value] of Object.entries(expectedLayout)) {
      expect(defaults.get(name)).toBe(value);
    }

    const narrowBodies = extractRuleBodies(cleaned, '.kb-chat[data-layout="narrow"]', true);
    const narrowProps = parseCustomProperties(narrowBodies.join("\n"));
    expect(narrowProps.get("--kb-chat-gutter")).toBe("var(--kb-space-4)");

    const rootShellBodies = extractRuleBodies(cleaned, ".kb-chat", true);
    const rootShell = rootShellBodies.join("\n");
    expect(rootShell).toMatch(/container-type:\s*size\s*;/);
    expect(rootShell).toMatch(/contain-intrinsic-block-size:\s*[1-9]\d*(?:\.\d+)?rem\s*;/);

    expect(cleaned).toMatch(/@property\s+--kb-chat-covered\s*\{[^}]*syntax:\s*"<number>"/);
    expect(cleaned).toMatch(/@property\s+--kb-chat-current\s*\{[^}]*syntax:\s*"<number>"/);

    const expectedDurationsMs: Record<string, number> = {
      "--kb-chat-fade-duration": 100,
      "--kb-chat-beat-duration": 80,
      "--kb-chat-stagger-duration": 30,
      "--kb-chat-turn-duration": 200,
      "--kb-chat-word-duration": 140,
      "--kb-chat-shimmer-duration": 1800,
      "--kb-chat-fold-duration": 280,
      "--kb-chat-swap-duration": 180,
      "--kb-chat-index-duration": 400,
      "--kb-chat-reach-duration": 640,
      "--kb-chat-regroup-duration": 360,
      "--kb-chat-sweep-duration": 1100,
      "--kb-chat-settle-duration": 320,
      "--kb-chat-conflict-duration": 380,
      "--kb-chat-return-duration": 360,
      "--kb-chat-jump-duration": 240,
      "--kb-chat-chip-duration": 400,
      "--kb-chat-axis-duration": 280,
      "--kb-chat-landing-duration": 1200,
    };
    for (const [name, expectedMs] of Object.entries(expectedDurationsMs)) {
      const raw = defaults.get(name);
      expect(raw).toBeDefined();
      const resolved = resolveTokenValue(raw ?? "", tokenValues);
      expect(parseDurationMs(resolved)).toBe(expectedMs);
    }

    const expectedMotionRefs: Record<string, string> = {
      "--kb-chat-fade-easing": "var(--kb-motion-easing-enter)",
      "--kb-chat-turn-easing": "var(--kb-motion-easing-enter)",
      "--kb-chat-fold-easing": "var(--kb-motion-easing-standard)",
      "--kb-chat-index-duration": "var(--kb-motion-duration-spring-snap)",
      "--kb-chat-index-easing": "var(--kb-motion-easing-spring-snap)",
      "--kb-chat-reach-duration": "var(--kb-motion-duration-spring-exhale)",
      "--kb-chat-reach-easing": "var(--kb-motion-easing-spring-exhale)",
      "--kb-chat-regroup-duration": "var(--kb-motion-duration-spring-engage)",
      "--kb-chat-regroup-easing": "var(--kb-motion-easing-spring-engage)",
      "--kb-chat-settle-duration": "var(--kb-motion-duration-spring-press)",
      "--kb-chat-settle-easing": "var(--kb-motion-easing-spring-press)",
      "--kb-chat-return-duration": "var(--kb-motion-duration-spring-engage)",
      "--kb-chat-return-easing": "var(--kb-motion-easing-spring-engage)",
      "--kb-chat-chip-duration": "var(--kb-motion-duration-spring-snap)",
      "--kb-chat-chip-easing": "var(--kb-motion-easing-spring-snap)",
      "--kb-chat-axis-easing": "var(--kb-motion-easing-standard)",
    };
    for (const [name, expectedRef] of Object.entries(expectedMotionRefs)) {
      expect(defaults.get(name)).toBe(expectedRef);
    }

    const expectedTravelAndScale: Record<string, string> = {
      "--kb-chat-turn-travel": "8px",
      "--kb-chat-regroup-travel": "1",
      "--kb-chat-settle-scale": "0.94",
      "--kb-chat-conflict-travel": "4px",
      "--kb-chat-return-travel": "12px",
      "--kb-chat-jump-travel": "24px",
      "--kb-chat-chip-travel": "12px",
      "--kb-chat-chip-scale": "0.92",
      "--kb-chat-axis-travel": "32px",
    };
    for (const [name, value] of Object.entries(expectedTravelAndScale)) {
      expect(defaults.get(name)).toBe(value);
    }
  });

  test("zeroes travel and caps every duration at <= 120ms under prefers-reduced-motion and forced-colors", async () => {
    const [css, tokensRaw] = await Promise.all([
      readFile(coreStylesPath, "utf8"),
      readFile(join(repoRoot, "packages/tokens/tokens.json"), "utf8"),
    ]);
    const tokenValues = collectTokenValues(JSON.parse(tokensRaw) as Record<string, TokenNode>);
    const cleaned = stripComments(css);

    const baseDefaults = parseCustomProperties(
      extractRuleBodies(cleaned, ":where(:root)", true).join("\n"),
    );
    const travelTokens = [...baseDefaults.keys()].filter((k) => k.endsWith("-travel"));
    const durationTokens = [...baseDefaults.keys()].filter((k) => k.endsWith("-duration"));
    const scaleTokens = [...baseDefaults.keys()].filter((k) => k.endsWith("-scale"));

    expect(travelTokens.length).toBeGreaterThan(0);
    expect(durationTokens.length).toBeGreaterThan(0);

    for (const query of [
      "@media (prefers-reduced-motion: reduce)",
      "@media (forced-colors: active)",
    ]) {
      const mediaBlock = extractMediaBlock(cleaned, query);
      // Use :root (not :where(:root)) so reduced-motion and forced-colors overrides beat host :root defaults.
      const overrideBodies = extractRuleBodies(mediaBlock, ":root");
      expect(overrideBodies.length).toBe(1);
      expect(extractRuleBodies(mediaBlock, ":where(:root)")).toEqual([]);
      const overrides = parseCustomProperties(overrideBodies[0] ?? "");

      for (const token of travelTokens) {
        const effective = overrides.get(token) ?? baseDefaults.get(token) ?? "";
        expect(effective === "0" || effective === "0px").toBe(true);
      }

      for (const token of durationTokens) {
        const raw = overrides.get(token) ?? baseDefaults.get(token) ?? "";
        const resolved = resolveTokenValue(raw, tokenValues);
        const ms = parseDurationMs(resolved);
        expect(Number.isFinite(ms)).toBe(true);
        expect(ms).toBeLessThanOrEqual(120);
      }

      for (const token of scaleTokens) {
        const effective = overrides.get(token) ?? baseDefaults.get(token) ?? "";
        expect(effective).toBe("1");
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

    // Scroll reservation lives on non-shrinking .kb-chat-extent so .kb-chat-thread keeps natural height.
    expect(css).not.toContain(".kb-chat-scroll::before");
    expect(css).toMatch(/\.kb-chat-extent\s*\{[^}]*flex:\s*0 0 auto;/);
    expect(css).toMatch(/\.kb-chat-extent\s*\{[^}]*min-height:\s*var\(--kb-chat-held\);/);
    expect(css).not.toMatch(/\.kb-chat-thread\s*\{[^}]*min-height:\s*var\(--kb-chat-held\);/);

    // Running marks keep running style across freshness states; only received decisions sweep ruler.
    expect(css).toContain('.kb-chat-mark[data-freshness="stale"]:not([data-outcome="running"])');
    expect(css).toContain('.kb-chat-mark[data-freshness="unknown"]:not([data-outcome="running"])');
    expect(css).toContain('.kb-chat-review[data-receipt="unconfirmed"] .kb-chat-ruler-bar');
    expect(css).toContain('.kb-chat-review[data-receipt="received"] .kb-chat-ruler-bar');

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

    // Shell live region, floating jump control, history/empty states, and return-focus highlight exist.
    expect(css).toContain(".kb-chat-sr");
    expect(css).toContain(".kb-chat-jump");
    expect(css).toContain('.kb-chat-jump[data-shown="false"]');
    expect(css).toContain(".kb-chat-history");
    expect(css).toContain('.kb-chat-turn[data-kind="empty"]');
    expect(css).toContain('.kb-chat [data-returned=""]');
    expect(css).toMatch(
      /\.kb-chat-pane > header > h3:last-child\s*\{[^}]*font-weight:\s*var\(--kb-font-weight-regular\)/,
    );

    // Composer and ActivityGroup DOM contract selectors exist.
    expect(css).toContain(".kb-chat-dock");
    expect(css).toContain('.kb-chat-dock[data-tall="true"]');
    expect(css).toContain(".kb-chat-well");
    expect(css).toContain(".kb-chat-bar");
    expect(css).toContain(".kb-chat-hint");
    expect(css).toContain(".kb-chat-tray");
    expect(css).toMatch(/\.kb-chat-tray\s*\{[^}]*max-height:\s*min\([^}]*overflow:\s*hidden auto/);
    expect(css).toContain(".kb-chat-activity");
    expect(css).toContain(".kb-chat-now");
    expect(css).toContain("var(--kb-chat-sent");

    // SentMessage clamping, half-height open scroll cap, fold button, and wide line-height parity.
    expect(css).toContain('.kb-chat-said[data-clamped="true"]');
    expect(css).toMatch(
      /\.kb-chat-said\[data-clamped="false"\]\s*\{[^}]*max-height:\s*var\(--kb-chat-most\)[^}]*overflow:\s*hidden auto/,
    );
    expect(css).toMatch(/\.kb-chat-more\s*\{[^}]*min-height:\s*1\.75rem/);
    expect(containerBlock).toContain('.kb-chat[data-layout="wide"] .kb-chat-said');

    // CoverageRuler track ticks, index triangle, and labels.
    expect(css).toContain(".kb-chat-ruler-track");
    expect(css).toContain(".kb-chat-ruler-index::before");
    expect(css).toContain(".kb-chat-ruler-label");

    // Host-rendered answer prose uses layered zero-specificity :where(.kb-chat-prose ...) rules
    // and excludes component-owned code frames ([data-kb-surface], [data-block]).
    const layerOrderPos = css.indexOf("@layer kbui.tokens, kbui.reset, kbui.components;");
    const componentsLayerPos = css.indexOf("@layer kbui.components {");
    expect(layerOrderPos).toBeGreaterThanOrEqual(0);
    expect(componentsLayerPos).toBeGreaterThan(layerOrderPos);
    const proseSelectors = extractSelectors(css).filter(({ selector }) =>
      selector.includes(".kb-chat-prose"),
    );
    expect(proseSelectors.length).toBeGreaterThan(0);
    for (const { selector, atRules } of proseSelectors) {
      expect(selector).toMatch(/^:where\(\.kb-chat-prose\b/);
      expect(atRules).toContain("@layer kbui.components");
    }
    expect(css).toMatch(/:where\(\.kb-chat-prose[^)]*h1[^)]*h2[^)]*h3[^)]*h4/);
    expect(css).toMatch(/:where\(\.kb-chat-prose\s+li\)::marker/);
    expect(css).toMatch(
      /:where\(\.kb-chat-prose\s+pre:not\([^)]*\[data-kb-surface\]\s+pre[^)]*\[data-block\]\s+pre[^)]*\)\)\s*\{[^}]*max-height:\s*var\(--kb-chat-most\);[^}]*overflow:\s*auto;/,
    );
    expect(css).toMatch(
      /:where\(\.kb-chat-prose\s+code:not\([^)]*\[data-kb-surface\][^)]*\)\)\s*\{[^}]*font-size:\s*var\(--kb-text-caption-size\);/,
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
    expect(forcedBlock).toContain(".kb-chat-now");
    expect(forcedBlock).toMatch(
      /\.kb-chat-mark\[data-freshness="fresh"\]:not\(\[data-outcome="running"\]\)\s*\{[^}]*background:\s*CanvasText[^}]*forced-color-adjust:\s*none/,
    );
    expect(forcedBlock).toContain("Highlight");
    expect(forcedBlock).toContain("Mark");
    expect(forcedBlock).toContain("forced-color-adjust: none");
    expect(forcedBlock).toMatch(/animation:\s*none|animation-duration:\s*0/);

    const reducedMotionBlock = extractMediaBlock(css, "@media (prefers-reduced-motion: reduce)");
    expect(reducedMotionBlock.length).toBeGreaterThan(0);
    expect(reducedMotionBlock).toContain(".kb-chat-now");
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
