import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { useState } from "react";
import { type ChatDetail, Root, useChatContext } from "./Root";

if (typeof globalThis.document === "undefined") {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost/",
  });
  const win = dom.window;
  Object.defineProperty(globalThis, "window", { value: win, configurable: true });
  Object.defineProperty(globalThis, "document", { value: win.document, configurable: true });
  Object.defineProperty(globalThis, "navigator", { value: win.navigator, configurable: true });
  Object.defineProperty(globalThis, "HTMLElement", { value: win.HTMLElement, configurable: true });
  Object.defineProperty(globalThis, "SVGElement", { value: win.SVGElement, configurable: true });
  Object.defineProperty(globalThis, "Node", { value: win.Node, configurable: true });
  Object.defineProperty(globalThis, "Element", { value: win.Element, configurable: true });
  Object.defineProperty(globalThis, "Event", { value: win.Event, configurable: true });
  Object.defineProperty(globalThis, "MouseEvent", { value: win.MouseEvent, configurable: true });
  Object.defineProperty(globalThis, "KeyboardEvent", {
    value: win.KeyboardEvent,
    configurable: true,
  });
  Object.defineProperty(globalThis, "MutationObserver", {
    value: win.MutationObserver,
    configurable: true,
  });
  Object.defineProperty(globalThis, "getComputedStyle", {
    value: win.getComputedStyle.bind(win),
    configurable: true,
  });
  const raf = (cb: FrameRequestCallback) => Number(setTimeout(() => cb(Date.now()), 0));
  const caf = (id: number) => clearTimeout(id);
  win.requestAnimationFrame = raf;
  win.cancelAnimationFrame = caf;
  Object.defineProperty(globalThis, "requestAnimationFrame", { value: raf, configurable: true });
  Object.defineProperty(globalThis, "cancelAnimationFrame", { value: caf, configurable: true });
}
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

interface ObserverRecord {
  readonly callback: ResizeObserverCallback;
  readonly targets: Set<Element>;
}

const observers: ObserverRecord[] = [];
const originalResizeObserver = globalThis.ResizeObserver;

class MockResizeObserver implements ResizeObserver {
  private readonly record: ObserverRecord;
  constructor(callback: ResizeObserverCallback) {
    this.record = { callback, targets: new Set() };
    observers.push(this.record);
  }
  observe(target: Element) {
    this.record.targets.add(target);
  }
  unobserve(target: Element) {
    this.record.targets.delete(target);
  }
  disconnect() {
    this.record.targets.clear();
  }
}

function setContainerWidth(el: Element, width: number) {
  Object.defineProperty(el, "clientWidth", { value: width, configurable: true });
  for (const record of observers) {
    if (record.targets.has(el)) {
      record.callback(
        [{ target: el, contentRect: { width } as DOMRectReadOnly } as ResizeObserverEntry],
        {} as ResizeObserver,
      );
    }
  }
}

beforeEach(() => {
  observers.length = 0;
  Object.defineProperty(globalThis, "ResizeObserver", {
    value: MockResizeObserver,
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
  Object.defineProperty(globalThis, "ResizeObserver", {
    value: originalResizeObserver,
    configurable: true,
  });
});

describe("Root", () => {
  test("adapts wide/narrow/touch layouts, preserves drafts on stacked narrow detail, and restores focus (AC-002)", () => {
    function Harness({ touch = false, sheet = false }: { touch?: boolean; sheet?: boolean }) {
      const [detail, setDetail] = useState<ChatDetail | null>(null);
      return (
        <Root touch={touch} detail={detail} onCloseDetail={() => setDetail(null)}>
          <button
            type="button"
            data-origin="review-check"
            onClick={() =>
              setDetail({
                title: "Compare",
                backTo: "review",
                sheet,
                content: <p>Diff body</p>,
              })
            }
          >
            Inspect check
          </button>
          <textarea aria-label="Message" />
        </Root>
      );
    }

    const view = render(<Harness />);
    const root = view.getByRole("region", { name: "KB Chat" });
    const main = root.querySelector<HTMLElement>(".kb-chat-main");
    const composer = view.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    const inspectBtn = view.getByRole("button", { name: "Inspect check" });
    expect(main).not.toBeNull();
    expect(root.className).toContain("kb-chat");
    expect(root.getAttribute("data-pane")).toBe("closed");

    fireEvent.change(composer, { target: { value: "Keep this unsent draft" } });
    expect(composer.value).toBe("Keep this unsent draft");

    // Wide layout (>= 760px): detail opens beside main with Close {title} icon button.
    act(() => {
      setContainerWidth(root, 800);
    });
    expect(root.getAttribute("data-layout")).toBe("wide");

    inspectBtn.focus();
    fireEvent.click(inspectBtn);

    expect(root.getAttribute("data-pane")).toBe("open");
    expect(main?.hasAttribute("inert")).toBe(false);
    expect(root.querySelector("aside.kb-chat-pane")).not.toBeNull();
    expect(view.getByRole("button", { name: "Close Compare" })).not.toBeNull();
    expect(view.queryByRole("button", { name: "Back to review" })).toBeNull();

    // Pressing Escape while focus is in the composer closes the pane without moving focus.
    composer.focus();
    expect(document.activeElement).toBe(composer);
    fireEvent.keyDown(composer, { key: "Escape" });
    expect(root.getAttribute("data-pane")).toBe("closed");
    expect(document.activeElement).toBe(composer);
    expect(composer.value).toBe("Keep this unsent draft");

    // Narrow layout (< 760px): stacked detail sets inert on .kb-chat-main while keeping it mounted.
    act(() => {
      setContainerWidth(root, 480);
    });
    expect(root.getAttribute("data-layout")).toBe("narrow");

    inspectBtn.focus();
    fireEvent.click(inspectBtn);

    expect(root.getAttribute("data-pane")).toBe("open");
    expect(main?.hasAttribute("inert")).toBe(true);
    const backBtn = view.getByRole("button", { name: "Back to review" });
    expect(document.activeElement).toBe(backBtn);
    expect(composer.isConnected).toBe(true);
    expect(composer.value).toBe("Keep this unsent draft");

    // Closing via Back restores focus to trigger and marks data-returned highlight.
    fireEvent.click(backBtn);
    expect(root.getAttribute("data-pane")).toBe("closed");
    expect(main?.hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(inspectBtn);
    expect(inspectBtn.hasAttribute("data-returned")).toBe(true);
    expect(composer.value).toBe("Keep this unsent draft");

    // Closing via Escape from inside pane also restores focus to trigger.
    fireEvent.click(inspectBtn);
    const pane = root.querySelector<HTMLElement>("aside.kb-chat-pane");
    expect(pane).not.toBeNull();
    if (pane) fireEvent.keyDown(pane, { key: "Escape" });
    expect(root.getAttribute("data-pane")).toBe("closed");
    expect(document.activeElement).toBe(inspectBtn);

    // Touch forces narrow layout even at >= 760px.
    view.rerender(<Harness touch />);
    act(() => {
      setContainerWidth(root, 960);
    });
    expect(root.getAttribute("data-touch")).toBe("true");
    expect(root.getAttribute("data-layout")).toBe("narrow");

    // Half-height sheet in narrow layout keeps .kb-chat-main non-inert and sets data-sheet="true".
    view.rerender(<Harness sheet />);
    act(() => {
      setContainerWidth(root, 480);
    });
    fireEvent.click(inspectBtn);
    expect(root.getAttribute("data-sheet")).toBe("true");
    expect(main?.hasAttribute("inert")).toBe(false);
  });

  test("exposes one non-focusable polite live region that speaks once in host words without moving focus (AC-004)", () => {
    const announcerRef: { current: ((msg: string, key?: string | number) => void) | null } = {
      current: null,
    };

    function ContextProbe() {
      const ctx = useChatContext();
      announcerRef.current = ctx?.announce ?? null;
      return <button type="button">Keep focus here</button>;
    }

    const view = render(
      <Root announcement="Checks passed on commit r4.">
        <ContextProbe />
      </Root>,
    );

    const statusNodes = view.container.querySelectorAll('[role="status"], [aria-live]');
    expect(statusNodes.length).toBe(1);
    const liveRegion = statusNodes[0] as HTMLElement;
    expect(liveRegion.tagName).toBe("P");
    expect(liveRegion.className).toContain("kb-chat-sr");
    expect(liveRegion.getAttribute("role")).toBe("status");
    expect(liveRegion.getAttribute("aria-live")).toBe("polite");
    expect(liveRegion.getAttribute("aria-atomic")).toBe("true");
    expect(liveRegion.hasAttribute("tabindex")).toBe(false);
    expect(liveRegion.textContent).toBe("Checks passed on commit r4.");

    const focusBtn = view.getByRole("button", { name: "Keep focus here" });
    focusBtn.focus();
    expect(document.activeElement).toBe(focusBtn);

    const mo = new MutationObserver(() => {});
    mo.observe(liveRegion, { childList: true, characterData: true, subtree: true });

    // Re-rendering with the same announcement deduplicates and does not move focus.
    view.rerender(
      <Root announcement="Checks passed on commit r4.">
        <ContextProbe />
      </Root>,
    );
    expect(mo.takeRecords()).toHaveLength(0);
    expect(document.activeElement).toBe(focusBtn);

    // Distinct host wording updates once without stealing focus.
    view.rerender(
      <Root announcement="Recheck failed on commit r5.">
        <ContextProbe />
      </Root>,
    );
    expect(mo.takeRecords().length).toBeGreaterThan(0);
    expect(liveRegion.textContent).toBe("Recheck failed on commit r5.");
    expect(document.activeElement).toBe(focusBtn);

    // Context announce() deduplicates repeated messages and never moves focus.
    act(() => {
      announcerRef.current?.("Earlier messages loaded.");
    });
    expect(mo.takeRecords().length).toBeGreaterThan(0);
    expect(liveRegion.textContent).toBe("Earlier messages loaded.");
    const firstNode = liveRegion.firstElementChild;
    act(() => {
      announcerRef.current?.("Earlier messages loaded.");
    });
    expect(mo.takeRecords()).toHaveLength(0);
    expect(liveRegion.firstElementChild).toBe(firstNode);
    expect(document.activeElement).toBe(focusBtn);

    // Distinct event keys with identical wording mutate the live region so AT speaks again.
    act(() => {
      announcerRef.current?.("Earlier messages loaded.", "req-1");
    });
    expect(mo.takeRecords().length).toBeGreaterThan(0);
    const req1Node = liveRegion.firstElementChild;
    expect(req1Node).not.toBe(firstNode);
    act(() => {
      announcerRef.current?.("Earlier messages loaded.", "req-2");
    });
    expect(mo.takeRecords().length).toBeGreaterThan(0);
    const req2Node = liveRegion.firstElementChild;
    expect(req2Node).not.toBe(req1Node);
    expect(liveRegion.textContent).toBe("Earlier messages loaded.");
    act(() => {
      announcerRef.current?.("Earlier messages loaded.", "req-2");
    });
    expect(mo.takeRecords()).toHaveLength(0);
    expect(liveRegion.firstElementChild).toBe(req2Node);

    // Distinct announcement prop IDs with identical wording also mutate without stealing focus.
    view.rerender(
      <Root announcement={{ id: "e1", message: "Earlier messages loaded." }}>
        <ContextProbe />
      </Root>,
    );
    expect(mo.takeRecords().length).toBeGreaterThan(0);
    const prop1Node = liveRegion.firstElementChild;
    view.rerender(
      <Root announcement={{ id: "e2", message: "Earlier messages loaded." }}>
        <ContextProbe />
      </Root>,
    );
    expect(mo.takeRecords().length).toBeGreaterThan(0);
    expect(liveRegion.firstElementChild).not.toBe(prop1Node);
    expect(document.activeElement).toBe(focusBtn);

    mo.disconnect();
  });

  test("recovers pane focus across narrow/wide layout transitions while detail stays open", () => {
    function Harness() {
      const [detail, setDetail] = useState<ChatDetail | null>(null);
      return (
        <Root detail={detail} onCloseDetail={() => setDetail(null)}>
          <button
            type="button"
            onClick={() =>
              setDetail({
                title: "Compare",
                backTo: "review",
                content: <button type="button">Pane inner action</button>,
              })
            }
          >
            Open detail
          </button>
          <textarea aria-label="Message" />
        </Root>
      );
    }

    const view = render(<Harness />);
    const root = view.getByRole("region", { name: "KB Chat" });
    const openBtn = view.getByRole("button", { name: "Open detail" });
    const composer = view.getByRole("textbox", { name: "Message" });

    // Narrow with non-nested detail open -> Back button holds focus.
    act(() => {
      setContainerWidth(root, 480);
    });
    openBtn.focus();
    fireEvent.click(openBtn);
    const backBtn = view.getByRole("button", { name: "Back to review" });
    expect(document.activeElement).toBe(backBtn);

    // Expanding to wide removes Back button -> focus recovers to surviving pane heading.
    act(() => {
      setContainerWidth(root, 860);
    });
    expect(view.queryByRole("button", { name: "Back to review" })).toBeNull();
    const pane = root.querySelector<HTMLElement>("aside.kb-chat-pane");
    expect(pane).not.toBeNull();
    expect(pane?.contains(document.activeElement)).toBe(true);

    // Shrinking back to narrow while composer has focus moves focus into the pane instead of inert main.
    composer.focus();
    expect(document.activeElement).toBe(composer);
    act(() => {
      setContainerWidth(root, 480);
    });
    const backBtnAgain = view.getByRole("button", { name: "Back to review" });
    expect(document.activeElement).toBe(backBtnAgain);

    // Surviving control inside pane body keeps focus across narrow -> wide resize.
    const innerBtn = view.getByRole("button", { name: "Pane inner action" });
    innerBtn.focus();
    expect(document.activeElement).toBe(innerBtn);
    act(() => {
      setContainerWidth(root, 860);
    });
    expect(document.activeElement).toBe(innerBtn);
  });
});
