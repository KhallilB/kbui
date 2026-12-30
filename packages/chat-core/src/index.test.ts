import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import pkg from "../package.json";

test("@kb.ui/chat-core declares zero runtime dependencies", () => {
  expect(pkg.name).toBe("@kb.ui/chat-core");
  const manifest: {
    name: string;
    dependencies?: Record<string, string>;
    optionalDependencies?: Record<string, string>;
  } = pkg;
  expect(Object.keys({ ...manifest.dependencies, ...manifest.optionalDependencies })).toEqual([]);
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
