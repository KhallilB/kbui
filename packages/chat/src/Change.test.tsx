import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { Change, type ChangeLine } from "./Change";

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
  Object.defineProperty(globalThis, "File", { value: win.File, configurable: true });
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

afterEach(() => {
  cleanup();
});

const makeLines = (count: number): readonly ChangeLine[] =>
  Array.from({ length: count }, (_, i) => ({
    sign: i % 3 === 0 ? " " : i % 3 === 1 ? "-" : "+",
    text: `const line_${i + 1} = ${i + 1};`,
  }));

describe("Change", () => {
  test("AC-001: folds changes over 16 lines to 12 with Show all {n} lines, and shows <= 16 lines without a button", () => {
    const sixteen = render(<Change lines={makeLines(16)} />);
    expect(sixteen.container.querySelectorAll(".kb-chat-line").length).toBe(16);
    expect(sixteen.queryByRole("button")).toBeNull();
    cleanup();

    const seventeen = render(<Change lines={makeLines(17)} />);
    const root = seventeen.container.querySelector<HTMLElement>(".kb-chat-change");
    const region = seventeen.getByRole("region", { name: "Proposed change" });
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(root?.getAttribute("data-open")).toBe("false");
    expect(seventeen.container.querySelectorAll(".kb-chat-line").length).toBe(12);

    const toggle = seventeen.getByRole("button", { name: "Show all 17 lines" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(toggle);
    expect(root?.getAttribute("data-open")).toBe("true");
    expect(seventeen.container.querySelectorAll(".kb-chat-line").length).toBe(17);
    expect(
      seventeen.getByRole("button", { name: "Show first 12 lines" }).getAttribute("aria-expanded"),
    ).toBe("true");

    fireEvent.click(seventeen.getByRole("button", { name: "Show first 12 lines" }));
    expect(root?.getAttribute("data-open")).toBe("false");
    expect(seventeen.container.querySelectorAll(".kb-chat-line").length).toBe(12);
  });

  test("AC-003: names added and removed lines for screen readers rather than relying on color alone", () => {
    const lines: readonly ChangeLine[] = [
      { sign: " ", text: "const timeoutMs = 15000;" },
      { sign: "-", text: "const retries = 5;" },
      { sign: "+", text: "const retries = 3;" },
    ];
    const view = render(<Change lines={lines} label="Worker timeout change" />);
    expect(view.getByRole("region", { name: "Worker timeout change" })).not.toBeNull();

    const rows = [...view.container.querySelectorAll<HTMLElement>(".kb-chat-line")];
    expect(rows.map((r) => r.dataset.line)).toEqual(["same", "removed", "added"]);

    // Visual signs are hidden from assistive technology; added/removed carry explicit sr-only words.
    for (const row of rows) {
      expect(row.querySelector(":scope > span:first-child")?.getAttribute("aria-hidden")).toBe(
        "true",
      );
    }
    expect(rows[0]?.querySelector(".kb-chat-sr")).toBeNull();
    expect(rows[1]?.querySelector(".kb-chat-sr")?.textContent).toBe("removed: ");
    expect(rows[2]?.querySelector(".kb-chat-sr")?.textContent).toBe("added: ");
  });
});
