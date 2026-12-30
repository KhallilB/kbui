import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { act, cleanup, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { CoverageRuler } from "./CoverageRuler";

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
    getComputedStyle: win.getComputedStyle.bind(win),
  })) {
    Object.defineProperty(globalThis, k, { value: v, configurable: true });
  }
}
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const resizeCallbacks = new Set<() => void>();
class MockResizeObserver {
  private cb: () => void;
  constructor(cb: () => void) {
    this.cb = cb;
  }
  observe() {
    resizeCallbacks.add(this.cb);
  }
  unobserve() {}
  disconnect() {
    resizeCallbacks.delete(this.cb);
  }
}

let savedRO: PropertyDescriptor | undefined;
beforeEach(() => {
  savedRO = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
  Object.defineProperty(globalThis, "ResizeObserver", {
    value: MockResizeObserver,
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  cleanup();
  resizeCallbacks.clear();
  if (savedRO) Object.defineProperty(globalThis, "ResizeObserver", savedRO);
  else Reflect.deleteProperty(globalThis, "ResizeObserver");
});

describe("CoverageRuler", () => {
  test("renders aria-hidden ruler with positions, tone, and all labels when <= 4 revisions", () => {
    const view = render(
      <CoverageRuler
        revisions={["r10", "r11", "r12", "r13"]}
        coveredRevision="r11"
        currentRevision="r13"
        tone="behind"
      />,
    );
    const ruler = view.container.querySelector<HTMLElement>(".kb-chat-ruler");
    expect(ruler?.getAttribute("aria-hidden")).toBe("true");
    expect(ruler?.getAttribute("data-tone")).toBe("behind");
    expect(ruler?.getAttribute("data-labels")).toBe("true");
    expect(Number(ruler?.style.getPropertyValue("--kb-chat-covered"))).toBeCloseTo(1.6 / 3.9, 6);
    expect(Number(ruler?.style.getPropertyValue("--kb-chat-current"))).toBeCloseTo(3.6 / 3.9, 6);

    expect(ruler?.querySelector(".kb-chat-ruler-track")).not.toBeNull();
    expect(ruler?.querySelector(".kb-chat-ruler-bar")).not.toBeNull();
    expect(ruler?.querySelector(".kb-chat-ruler-gap")).not.toBeNull();
    expect(ruler?.querySelector(".kb-chat-ruler-index")).not.toBeNull();

    const labels = [...view.container.querySelectorAll<HTMLElement>(".kb-chat-ruler-label")];
    expect(labels).toHaveLength(4);
    expect(labels[1]?.getAttribute("data-checked")).toBe("true");
    expect(labels[1]?.textContent).toContain("r11");
    expect(labels[1]?.textContent).toContain("checked");
    expect(labels[3]?.getAttribute("data-now")).toBe("true");
    expect(labels[3]?.textContent).toContain("r13");
    expect(labels[3]?.textContent).toContain("now");
  });

  test("omits ruler when revisions list is empty or current/covered is missing, and draws no bar when covered is null", () => {
    const missing = render(
      <CoverageRuler revisions={["r1", "r2"]} coveredRevision="r1" currentRevision="r9" />,
    );
    expect(missing.container.querySelector(".kb-chat-ruler")).toBeNull();
    cleanup();

    const noBar = render(
      <CoverageRuler revisions={["r1", "r2", "r3"]} coveredRevision={null} currentRevision="r3" />,
    );
    const ruler = noBar.container.querySelector<HTMLElement>(".kb-chat-ruler");
    expect(ruler).not.toBeNull();
    expect(ruler?.style.getPropertyValue("--kb-chat-covered")).toBe("0");
  });

  test("AC-005: with > 4 revisions labels only covered and current, and drops covered when they would touch", () => {
    const spaced = render(
      <CoverageRuler
        revisions={["r1", "r2", "r3", "r4", "r5", "r6"]}
        coveredRevision="r2"
        currentRevision="r6"
      />,
    );
    const spacedLabels = [
      ...spaced.container.querySelectorAll<HTMLElement>(".kb-chat-ruler-label"),
    ];
    expect(spacedLabels.map((el) => el.querySelector(".kb-chat-id")?.textContent)).toEqual([
      "r2",
      "r6",
    ]);
    cleanup();

    const touching = render(
      <CoverageRuler
        revisions={["r1", "r2", "r3", "r4", "r5", "r6"]}
        coveredRevision="r5"
        currentRevision="r6"
      />,
    );
    const touchingLabels = [
      ...touching.container.querySelectorAll<HTMLElement>(".kb-chat-ruler-label"),
    ];
    expect(touchingLabels.map((el) => el.querySelector(".kb-chat-id")?.textContent)).toEqual([
      "r6",
    ]);
  });

  test("restores a collision-hidden covered label when container widens or revisions update", () => {
    const view = render(
      <CoverageRuler
        revisions={["r1", "r2", "r3", "r4", "r5", "r6"]}
        coveredRevision="r2"
        currentRevision="r6"
      />,
    );
    const labels = [...view.container.querySelectorAll<HTMLElement>(".kb-chat-ruler-label")];
    expect(labels).toHaveLength(2);
    const [coveredEl, currentEl] = labels as [HTMLElement, HTMLElement];

    let coveredBox = { left: 40, right: 130, width: 90, top: 0, bottom: 18, height: 18 };
    let currentBox = { left: 120, right: 180, width: 60, top: 0, bottom: 18, height: 18 };
    coveredEl.getBoundingClientRect = () => coveredBox as DOMRect;
    currentEl.getBoundingClientRect = () => currentBox as DOMRect;

    act(() => {
      for (const cb of [...resizeCallbacks]) cb();
    });
    expect(coveredEl.getAttribute("data-hidden")).toBe("true");

    // Widening the container separates the labels and restores the covered label.
    coveredBox = { left: 40, right: 130, width: 90, top: 0, bottom: 18, height: 18 };
    currentBox = { left: 320, right: 380, width: 60, top: 0, bottom: 18, height: 18 };
    act(() => {
      for (const cb of [...resizeCallbacks]) cb();
    });
    expect(coveredEl.getAttribute("data-hidden")).toBeNull();

    // Shifting positions via revisions update or changing checkedWord/nowWord re-measures without ResizeObserver.
    coveredBox = { left: 100, right: 190, width: 90, top: 0, bottom: 18, height: 18 };
    currentBox = { left: 180, right: 240, width: 60, top: 0, bottom: 18, height: 18 };
    view.rerender(
      <CoverageRuler
        revisions={["r0", "r1", "r2", "r3", "r4", "r5", "r6"]}
        coveredRevision="r2"
        currentRevision="r6"
      />,
    );
    expect(coveredEl.getAttribute("data-hidden")).toBe("true");

    coveredBox = { left: 40, right: 100, width: 60, top: 0, bottom: 18, height: 18 };
    currentBox = { left: 180, right: 240, width: 60, top: 0, bottom: 18, height: 18 };
    view.rerender(
      <CoverageRuler
        revisions={["r0", "r1", "r2", "r3", "r4", "r5", "r6"]}
        coveredRevision="r2"
        currentRevision="r6"
        checkedWord="ok"
      />,
    );
    expect(coveredEl.getAttribute("data-hidden")).toBeNull();
  });

  test("omits label elements when labels={false}", () => {
    const view = render(
      <CoverageRuler
        revisions={["r1", "r2"]}
        coveredRevision="r1"
        currentRevision="r2"
        labels={false}
      />,
    );
    const ruler = view.container.querySelector<HTMLElement>(".kb-chat-ruler");
    expect(ruler?.getAttribute("data-labels")).toBe("false");
    expect(view.container.querySelectorAll(".kb-chat-ruler-label")).toHaveLength(0);
  });
});
