import { afterEach, describe, expect, mock, test } from "bun:test";
import { type Check, compareReviews } from "@kb.ui/chat-core";
import { cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { EvidenceStrip } from "./EvidenceStrip";
import { buildReviewCopy, resolveReviewRuler } from "./reviewCopy";

if (typeof globalThis.document === "undefined") {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" });
  const win = dom.window;
  for (const [k, v] of Object.entries({
    window: win,
    document: win.document,
    navigator: win.navigator,
    HTMLElement: win.HTMLElement,
    SVGElement: win.SVGElement,
    Node: win.Node,
    Element: win.Element,
    Event: win.Event,
    MouseEvent: win.MouseEvent,
    KeyboardEvent: win.KeyboardEvent,
    MutationObserver: win.MutationObserver,
    getComputedStyle: win.getComputedStyle.bind(win),
  })) {
    Object.defineProperty(globalThis, k, { value: v, configurable: true });
  }
}
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => cleanup());

describe("EvidenceStrip", () => {
  test("AC-001: renders standalone, delegates freshness to assessEvidence, emits semantic data-* and invokes onInspect", () => {
    const onInspect = mock(() => {});
    const checks: readonly Check<string>[] = [
      {
        id: "build",
        name: "Build",
        source: "ci",
        outcome: "passed",
        coveredRevision: "r12",
        checkedAt: "2026-01-01T00:00:00Z",
      },
      {
        id: "lint",
        name: "Lint",
        source: "ci",
        outcome: "failed",
        coveredRevision: "r13",
        checkedAt: "2026-01-01T00:00:01Z",
      },
      {
        id: "smoke",
        name: "Smoke",
        source: "ci",
        outcome: "unknown",
        coveredRevision: null,
        checkedAt: "2026-01-01T00:00:01Z",
      },
    ];

    const view = render(
      <EvidenceStrip checks={checks} currentRevision="r13" onInspect={onInspect} />,
    );
    const list = view.container.querySelector<HTMLElement>(".kb-chat-checks");
    expect(list?.getAttribute("data-freshness")).toBe("stale");
    expect(list?.getAttribute("data-outcome")).toBe("failed");

    const buttons = [...view.container.querySelectorAll<HTMLButtonElement>(".kb-chat-check")];
    expect(buttons).toHaveLength(3);
    expect(buttons[0]?.getAttribute("data-freshness")).toBe("stale");
    expect(buttons[0]?.textContent).toContain("Stale, passed on r12");
    expect(buttons[1]?.getAttribute("data-freshness")).toBe("fresh");
    expect(buttons[1]?.getAttribute("data-outcome")).toBe("failed");
    expect(buttons[1]?.textContent).toContain("Failed on r13");
    expect(buttons[2]?.getAttribute("data-freshness")).toBe("unknown");
    expect(buttons[2]?.textContent).toContain("Not known");

    fireEvent.click(buttons[1] as HTMLButtonElement);
    expect(onInspect).toHaveBeenCalledTimes(1);
  });

  test("AC-001/AC-002: integrates aria-hidden CoverageRuler using oldest finished check and states covered/current revisions in words with or without revisions", () => {
    const checks: readonly Check<string>[] = [
      {
        id: "build",
        name: "Build",
        source: "ci",
        outcome: "passed",
        coveredRevision: "r12",
        checkedAt: "2026-01-01T00:00:00Z",
      },
      {
        id: "tests",
        name: "Tests",
        source: "ci",
        outcome: "passed",
        coveredRevision: "r11",
        checkedAt: "2026-01-01T00:00:00Z",
      },
      {
        id: "lint",
        name: "Lint",
        source: "ci",
        outcome: "running",
        coveredRevision: "r13",
        checkedAt: "2026-01-01T00:00:01Z",
      },
    ];

    const withRevs = render(
      <EvidenceStrip
        checks={checks}
        currentRevision="r13"
        revisions={["r10", "r11", "r12", "r13"]}
      />,
    );
    const ruler = withRevs.container.querySelector<HTMLElement>(".kb-chat-ruler");
    expect(ruler?.getAttribute("aria-hidden")).toBe("true");
    expect(Number(ruler?.style.getPropertyValue("--kb-chat-covered"))).toBeCloseTo(1.6 / 3.9, 6);
    expect(Number(ruler?.style.getPropertyValue("--kb-chat-current"))).toBeCloseTo(3.6 / 3.9, 6);
    const summary = withRevs.container.querySelector<HTMLElement>(".kb-chat-sr");
    expect(summary?.textContent).toContain("r11");
    expect(summary?.textContent).toContain("r13");
    cleanup();

    const withoutRevs = render(<EvidenceStrip checks={checks} currentRevision="r13" />);
    expect(withoutRevs.container.querySelector(".kb-chat-ruler")).toBeNull();
    const fallbackSummary = withoutRevs.container.querySelector<HTMLElement>(".kb-chat-sr");
    expect(fallbackSummary?.textContent).toContain("r11");
    expect(fallbackSummary?.textContent).toContain("r13");
  });

  test("applies hidden and style visibility controls to the whole wrapper while preserving list attributes on ul", () => {
    const checks: readonly Check<string>[] = [
      {
        id: "build",
        name: "Build",
        source: "ci",
        outcome: "passed",
        coveredRevision: "r12",
        checkedAt: "2026-01-01T00:00:00Z",
      },
    ];
    const view = render(
      <EvidenceStrip
        checks={checks}
        currentRevision="r13"
        revisions={["r12", "r13"]}
        label="Checks"
        hidden
        style={{ display: "none" }}
      />,
    );
    const wrapper = view.container.querySelector<HTMLElement>(".kb-chat-evidence");
    const list = view.container.querySelector<HTMLElement>(".kb-chat-checks");
    expect(wrapper?.hidden).toBe(true);
    expect(wrapper?.style.display).toBe("none");
    expect(list?.getAttribute("aria-label")).toBe("Checks");
    expect(list?.hasAttribute("hidden")).toBe(false);
  });
});

describe("reviewCopy safety", () => {
  test("resolveReviewRuler returns null when any check has uncertifiable freshness (assistant/prose source)", () => {
    const proseCheck: Check<string> = {
      id: "build",
      name: "Build",
      source: "assistant",
      outcome: "passed",
      coveredRevision: "r2",
      checkedAt: "2026-01-01T00:00:00Z",
    };
    const cmp = compareReviews("r2", "r2", [proseCheck]);
    expect(cmp.checks[0]?.freshness).toBe("unknown");
    expect(resolveReviewRuler(["r1", "r2"], cmp, "r2")).toBeNull();
  });

  test("buildReviewCopy requires checks to cover base revision with certifiable freshness before claiming base coverage", () => {
    const passedOnR1: Check<string> = {
      id: "build",
      name: "Build",
      source: "ci",
      outcome: "passed",
      coveredRevision: "r1",
      checkedAt: "2026-01-01T00:00:00Z",
    };
    const cmpPassed = compareReviews("r2", "r3", [passedOnR1]);
    const copyPassed = buildReviewCopy({
      cmp: cmpPassed,
      blocked: "drifted",
      receipt: null,
      overdue: false,
      noun: "revision",
      app: "Workspace",
      next: undefined,
      applied: undefined,
      failureReason: undefined,
    });
    expect(copyPassed.first).toBe("Made from revision r2.");

    const runningOnR1: Check<string> = {
      ...passedOnR1,
      outcome: "running",
    };
    const cmpRunning = compareReviews("r2", "r3", [runningOnR1]);
    const copyRunning = buildReviewCopy({
      cmp: cmpRunning,
      blocked: "drifted",
      receipt: null,
      overdue: false,
      noun: "revision",
      app: "Workspace",
      next: undefined,
      applied: undefined,
      failureReason: undefined,
    });
    expect(copyRunning.first).toBe("Made from revision r2.");

    const proseOnR2: Check<string> = {
      ...passedOnR1,
      source: "assistant",
      coveredRevision: "r2",
    };
    const cmpProse = compareReviews("r2", "r3", [proseOnR2]);
    const copyProse = buildReviewCopy({
      cmp: cmpProse,
      blocked: "drifted",
      receipt: null,
      overdue: false,
      noun: "revision",
      app: "Workspace",
      next: undefined,
      applied: undefined,
      failureReason: undefined,
    });
    expect(copyProse.first).toBe("Made from revision r2.");

    // Mixed: one check covers r2 (failed) and another covers r1 (passed) -> "Checked on revision r2."
    const failedOnR2: Check<string> = {
      id: "tests",
      name: "Tests",
      source: "ci",
      outcome: "failed",
      coveredRevision: "r2",
      checkedAt: "2026-01-01T00:00:00Z",
    };
    const cmpMixed = compareReviews("r2", "r3", [passedOnR1, failedOnR2]);
    const copyMixed = buildReviewCopy({
      cmp: cmpMixed,
      blocked: "drifted",
      receipt: null,
      overdue: false,
      noun: "revision",
      app: "Workspace",
      next: undefined,
      applied: undefined,
      failureReason: undefined,
    });
    expect(copyMixed.first).toBe("Checked on revision r2.");
  });
});
