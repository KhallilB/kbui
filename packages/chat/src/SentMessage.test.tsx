import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { SentMessage } from "./SentMessage";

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
}
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

type ResizeCallback = () => void;
const resizeCallbacks = new Set<ResizeCallback>();
class MockResizeObserver {
  private cb: ResizeCallback;
  constructor(cb: ResizeCallback) {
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

function triggerResize() {
  act(() => {
    for (const cb of [...resizeCallbacks]) cb();
  });
}

function setMetrics(
  el: HTMLElement,
  metrics: { clientHeight: number; scrollHeight: number; offsetHeight?: number },
) {
  Object.defineProperty(el, "clientHeight", { value: metrics.clientHeight, configurable: true });
  Object.defineProperty(el, "scrollHeight", { value: metrics.scrollHeight, configurable: true });
  Object.defineProperty(el, "offsetHeight", {
    value: metrics.offsetHeight ?? metrics.clientHeight,
    configurable: true,
  });
}

let savedResizeDescriptor: PropertyDescriptor | undefined;

beforeEach(() => {
  savedResizeDescriptor = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
  Object.defineProperty(globalThis, "ResizeObserver", {
    value: MockResizeObserver,
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  cleanup();
  resizeCallbacks.clear();
  if (savedResizeDescriptor) {
    Object.defineProperty(globalThis, "ResizeObserver", savedResizeDescriptor);
  } else {
    Reflect.deleteProperty(globalThis, "ResizeObserver");
  }
});

describe("SentMessage", () => {
  test("hides the fold button when text fits without overflowing", () => {
    const view = render(<SentMessage text="Short question about retry limits." />);

    const article = view.getByRole("article", { name: "You" });
    expect(article.classList.contains("kb-chat-ask")).toBe(true);

    const said = article.querySelector<HTMLElement>(".kb-chat-said");
    expect(said).not.toBeNull();
    expect(said?.getAttribute("data-clamped")).toBe("true");
    expect(said?.getAttribute("role")).toBeNull();
    expect(said?.getAttribute("tabindex")).toBeNull();
    expect(view.queryByRole("button")).toBeNull();
  });

  test("shows Show all {n} words when overflowing, toggles to keyboard-scrollable region, and collapses back", () => {
    const text = "One two three four five six seven eight nine ten eleven twelve.";
    const view = render(<SentMessage text={text} />);

    const said = view.container.querySelector<HTMLElement>(".kb-chat-said");
    expect(said).not.toBeNull();
    if (!said) return;
    setMetrics(said, { clientHeight: 130, scrollHeight: 260, offsetHeight: 130 });
    triggerResize();

    const more = view.getByRole("button", { name: "Show all 12 words" });
    expect(more.classList.contains("kb-chat-more")).toBe(true);
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(more.getAttribute("aria-controls")).toBe(said.id);

    fireEvent.click(more);
    expect(said?.getAttribute("data-clamped")).toBe("false");
    expect(said?.getAttribute("role")).toBe("region");
    expect(said?.getAttribute("aria-label")).toBe("Your message");
    expect(said?.getAttribute("tabindex")).toBe("0");
    expect(more.getAttribute("aria-expanded")).toBe("true");
    expect(more.textContent).toBe("Show less");

    if (said) said.scrollTop = 180;
    fireEvent.click(more);
    expect(said?.scrollTop).toBe(0);
    expect(said?.getAttribute("data-clamped")).toBe("true");
    expect(said?.getAttribute("role")).toBeNull();
    expect(said?.getAttribute("aria-label")).toBeNull();
    expect(said?.getAttribute("tabindex")).toBeNull();
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(more.textContent).toBe("Show all 12 words");
  });

  test("re-measures on ResizeObserver updates and hides button once text fits", () => {
    const view = render(<SentMessage text="Alpha beta gamma delta epsilon zeta." />);
    const said = view.container.querySelector<HTMLElement>(".kb-chat-said") as HTMLElement;

    setMetrics(said, { clientHeight: 100, scrollHeight: 180 });
    triggerResize();
    expect(view.getByRole("button", { name: "Show all 6 words" })).not.toBeNull();

    setMetrics(said, { clientHeight: 100, scrollHeight: 100 });
    triggerResize();
    expect(view.queryByRole("button")).toBeNull();
  });

  test("animates height using fold duration token and skips animation when duration is 0ms", () => {
    const view = render(<SentMessage text="First second third fourth fifth." />);
    const said = view.container.querySelector<HTMLElement>(".kb-chat-said") as HTMLElement;
    const animateCalls: unknown[][] = [];
    said.animate = ((...args: unknown[]) => {
      animateCalls.push(args);
      return { cancel() {} } as unknown as Animation;
    }) as HTMLElement["animate"];

    setMetrics(said, { clientHeight: 120, scrollHeight: 240, offsetHeight: 120 });
    triggerResize();

    document.documentElement.style.setProperty("--kb-chat-fold-duration", "0ms");
    const more = view.getByRole("button", { name: "Show all 5 words" });
    fireEvent.click(more);
    expect(animateCalls.length).toBe(0);

    document.documentElement.style.setProperty("--kb-chat-fold-duration", "280ms");
    document.documentElement.style.setProperty("--kb-chat-fold-easing", "ease-out");
    setMetrics(said, { clientHeight: 240, scrollHeight: 240, offsetHeight: 240 });
    fireEvent.click(more);
    expect(animateCalls.length).toBe(1);
    expect(animateCalls[0]?.[1]).toEqual({ duration: 280, easing: "ease-out" });

    document.documentElement.style.removeProperty("--kb-chat-fold-duration");
    document.documentElement.style.removeProperty("--kb-chat-fold-easing");
  });

  test("supports host-translated labels and extra children without requiring text", () => {
    const view = render(
      <SentMessage
        text="Un deux trois."
        labels={{
          messageLabel: "Vous",
          scrollLabel: "Votre message",
          showAll: (n) => `Tout afficher (${n})`,
          showLess: "Réduire",
        }}
      >
        <div data-testid="extra-chips">chip</div>
      </SentMessage>,
    );

    const article = view.getByRole("article", { name: "Vous" });
    const said = article.querySelector<HTMLElement>(".kb-chat-said") as HTMLElement;
    setMetrics(said, { clientHeight: 100, scrollHeight: 200 });
    triggerResize();

    const more = view.getByRole("button", { name: "Tout afficher (3)" });
    fireEvent.click(more);
    expect(said.getAttribute("aria-label")).toBe("Votre message");
    expect(more.textContent).toBe("Réduire");
    expect(view.getByTestId("extra-chips").textContent).toBe("chip");

    cleanup();
    const attachmentOnly = render(
      <SentMessage>
        <div data-testid="only-child">attached</div>
      </SentMessage>,
    );
    expect(attachmentOnly.container.querySelector(".kb-chat-said")).toBeNull();
    expect(attachmentOnly.getByTestId("only-child").textContent).toBe("attached");
  });
});
