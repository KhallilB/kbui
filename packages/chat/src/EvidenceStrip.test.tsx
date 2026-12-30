import { afterEach, describe, expect, mock, test } from "bun:test";
import type { Check } from "@kb.ui/chat-core";
import { cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { EvidenceStrip } from "./EvidenceStrip";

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
});
