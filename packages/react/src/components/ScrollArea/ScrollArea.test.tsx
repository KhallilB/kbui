import { act, render, screen } from "@testing-library/react";
import { createRef, type ReactNode, StrictMode, Suspense } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ScrollArea } from "./ScrollArea";

describe("ScrollArea", () => {
  test("viewport is a named, keyboard-focusable region holding the content and forwards root ref", () => {
    const ref = createRef<HTMLDivElement>();
    const { container } = render(
      <ScrollArea ref={ref} label="Output" maxHeight="10rem">
        <p>line one</p>
      </ScrollArea>,
    );
    const region = screen.getByRole("region", { name: "Output" });
    expect(region).toHaveClass("kb-scrollarea-viewport");
    expect(region).toHaveAttribute("tabindex", "0");
    expect(region).toHaveTextContent("line one");
    const root = container.querySelector(".kb-scrollarea") as HTMLElement;
    expect(ref.current).toBe(root);
    expect(root.style.getPropertyValue("--_scrollarea-max-height")).toBe("10rem");
  });
});

// jsdom has no layout: model one scroller whose offset clamps like a browser's.
describe("ScrollArea stickToBottom", () => {
  let layout = { height: 0, client: 0, top: 0 };
  let reducedMotion = false;
  const observers = new Set<FakeResizeObserver>();
  const scrollTo = vi.fn((options: ScrollToOptions) => {
    if (options.behavior === "instant") layout.top = max();
  });
  const max = () => Math.max(0, layout.height - layout.client);

  class FakeResizeObserver {
    targets: Element[] = [];
    constructor(readonly callback: () => void) {}
    observe(target: Element) {
      this.targets.push(target);
      observers.add(this);
    }
    unobserve() {}
    disconnect() {
      observers.delete(this);
    }
  }

  beforeEach(() => {
    layout = { height: 500, client: 100, top: 0 };
    reducedMotion = false;
    observers.clear();
    scrollTo.mockClear();
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: reducedMotion && query.includes("reduced-motion"),
      addEventListener() {},
      removeEventListener() {},
    }));
    Object.defineProperties(HTMLElement.prototype, {
      scrollHeight: { configurable: true, get: () => layout.height },
      clientHeight: { configurable: true, get: () => layout.client },
      scrollTop: {
        configurable: true,
        get: () => Math.min(layout.top, max()),
        set: (top: number) => {
          layout.top = Math.min(Math.max(0, top), max());
        },
      },
      scrollTo: { configurable: true, value: scrollTo },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    for (const key of ["scrollHeight", "clientHeight", "scrollTop", "scrollTo"]) {
      Reflect.deleteProperty(HTMLElement.prototype, key);
    }
  });

  const region = () => screen.getByRole("region", { name: "Log" });
  function mount(
    props: { stickToBottom?: boolean; onStickChange?: (stuck: boolean) => void },
    children: ReactNode = <p>row</p>,
  ) {
    const view = (next: typeof props) => (
      <ScrollArea label="Log" {...next}>
        {children}
      </ScrollArea>
    );
    const result = render(view(props));
    return { ...result, update: (next: typeof props) => result.rerender(view(next)) };
  }
  // The follower watches the viewport and its content together.
  const followers = () =>
    [...observers].filter(
      (o) =>
        o.targets.includes(region()) && o.targets.includes(region().firstElementChild as Element),
    );
  function resize(change: Partial<typeof layout> = {}) {
    Object.assign(layout, change);
    layout.top = Math.min(layout.top, max());
    act(() => {
      for (const observer of followers()) observer.callback();
    });
  }
  function scrollEvent(top = layout.top) {
    layout.top = top;
    act(() => {
      region().dispatchEvent(new Event("scroll"));
    });
  }

  test("starts at the bottom instantly, then follows content and viewport resizes", () => {
    mount({ stickToBottom: true });
    expect(region().scrollTop).toBe(400);
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 500, behavior: "instant" });
    resize({ height: 600 });
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 600, behavior: "smooth" });
    scrollEvent(500);
    resize({ client: 60 });
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 600, behavior: "smooth" });
    scrollEvent(100);
    scrollEvent(500);
    expect(region()).not.toHaveFocus();
  });

  test("leaves scrolling alone when not requested", () => {
    mount({});
    expect(followers()).toHaveLength(0);
    expect(region().scrollTop).toBe(0);
    expect(region().style.overflowAnchor).toBe("");
  });

  test("reports each disengage and re-engage once", () => {
    const onStickChange = vi.fn();
    mount({ stickToBottom: true, onStickChange });
    resize();
    scrollEvent();
    expect(onStickChange).not.toHaveBeenCalled();

    scrollEvent(300);
    scrollEvent(200);
    expect(onStickChange.mock.calls).toEqual([[false]]);
    scrollTo.mockClear();
    resize({ height: 600 });
    expect(scrollTo).not.toHaveBeenCalled();

    scrollEvent(300);
    expect(onStickChange).toHaveBeenCalledTimes(1);
    scrollEvent(495);
    scrollEvent(500);
    expect(onStickChange.mock.calls).toEqual([[false], [true]]);
    resize({ height: 700 });
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  // Place a row's end in content coordinates; a removed or hidden one has no box.
  function place(row: Element, end: () => number) {
    vi.spyOn(region(), "getBoundingClientRect").mockImplementation(
      () => ({ top: 0, bottom: layout.client }) as DOMRect,
    );
    vi.spyOn(row, "getBoundingClientRect").mockImplementation(() => {
      const shown = row.isConnected && !row.closest("[hidden]");
      return { height: shown ? 20 : 0, bottom: shown ? end() - region().scrollTop : 0 } as DOMRect;
    });
  }
  const lastChild = () => region().firstElementChild?.lastElementChild as Element;

  test.each([
    ["a short row", 100, 520],
    ["a row taller than the gap left behind", 390, 560],
    ["a row exactly as tall as the gap", 390, 510],
  ])("resumes when %s lands before the scroll event for reaching the end", (_, from, height) => {
    const onStickChange = vi.fn();
    mount({ stickToBottom: true, onStickChange });
    place(lastChild(), () => 500);
    scrollEvent(from);
    layout.height = height;
    scrollEvent(400);
    expect(onStickChange.mock.calls).toEqual([[false], [true]]);
    // A capped log never resizes, so resuming itself has to catch up.
    expect(scrollTo).toHaveBeenLastCalledWith({ top: height, behavior: "smooth" });
  });

  // Scroll anchoring moves the offset by what was added above, so no row moves on screen.
  test.each([500, 500.3])("stays disengaged when history prepends above (offset %d)", (top) => {
    const onStickChange = vi.fn();
    mount({ stickToBottom: true, onStickChange });
    place(lastChild(), () => layout.height);
    scrollEvent(100);
    layout.height = 900;
    scrollEvent(top);
    expect(onStickChange.mock.calls).toEqual([[false]]);
  });

  test.each([
    ["a hidden element", { hidden: true }, 0],
    ["a sticky footer", { style: { position: "sticky" as const } }, 100],
  ])("stays disengaged when history prepends and the last child is %s", (_, props, shownAt) => {
    const onStickChange = vi.fn();
    mount(
      { stickToBottom: true, onStickChange },
      <>
        <p>row</p>
        <p {...props}>footer</p>
      </>,
    );
    place(screen.getByText("row"), () => layout.height);
    vi.spyOn(lastChild(), "getBoundingClientRect").mockImplementation(
      () => ({ height: "hidden" in props ? 0 : 20, bottom: shownAt }) as DOMRect,
    );
    scrollEvent(100);
    layout.height = 900;
    scrollEvent(500);
    expect(onStickChange.mock.calls).toEqual([[false]]);
  });

  // The cap drops a row above, so anchoring lowers the offset by the height just appended.
  test("resumes when a capped log trims and appends before the scroll event of a jump", () => {
    const onStickChange = vi.fn();
    mount({ stickToBottom: true, onStickChange });
    let end = 500;
    place(lastChild(), () => end);
    scrollEvent(100);
    end = 480;
    scrollEvent(380);
    expect(onStickChange.mock.calls).toEqual([[false], [true]]);
  });

  test("resumes when a row lands inside a wrapper around all rows", () => {
    const onStickChange = vi.fn();
    mount(
      { stickToBottom: true, onStickChange },
      <div>
        <p>first</p>
        <p>row</p>
      </div>,
    );
    place(screen.getByText("row"), () => 500);
    place(lastChild(), () => layout.height);
    place(screen.getByText("first"), () => 480);
    scrollEvent(390);
    layout.height = 520;
    scrollEvent(400);
    expect(onStickChange.mock.calls).toEqual([[false], [true]]);
  });

  // A virtualiser can unmount the row that was last, leaving only offsets to go by.
  test.each([
    ["resumes on a jump", 520, 400, [[false], [true]]],
    ["stays disengaged when history prepends", 900, 500, [[false]]],
  ])("with the last row gone, %s", (_, height, top, calls) => {
    const onStickChange = vi.fn();
    mount({ stickToBottom: true, onStickChange });
    const row = lastChild();
    place(row, () => 500);
    scrollEvent(100);
    row.remove();
    layout.height = height;
    scrollEvent(top);
    expect(onStickChange.mock.calls).toEqual(calls);
  });

  // Without scroll anchoring, trimming moves rows up while the reader stays put.
  test("stays disengaged when rows move but the offset does not", () => {
    const onStickChange = vi.fn();
    mount({ stickToBottom: true, onStickChange });
    let end = 500;
    place(lastChild(), () => end);
    scrollEvent(390);
    end = 480;
    scrollEvent();
    expect(onStickChange.mock.calls).toEqual([[false]]);
  });

  test("smooth follow never disengages itself, and an upward scroll wins at once", () => {
    const onStickChange = vi.fn();
    mount({ stickToBottom: true, onStickChange });
    resize({ height: 700 });
    scrollEvent(430);
    scrollEvent(480);
    layout.height = 900;
    scrollEvent(560);
    expect(onStickChange).not.toHaveBeenCalled();

    scrollEvent(550);
    scrollTo.mockClear();
    resize({ height: 1300 });
    expect(onStickChange.mock.calls).toEqual([[false]]);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  test("an upward scroll wins when a resize is delivered before its scroll event", () => {
    const onStickChange = vi.fn();
    mount({ stickToBottom: true, onStickChange });
    scrollTo.mockClear();
    layout.top = 320;
    resize({ height: 600 });
    expect(onStickChange.mock.calls).toEqual([[false]]);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  // Restarting a smooth scroll on every append never lets it catch up.
  test("jumps when content arrives before the last follow has landed", () => {
    mount({ stickToBottom: true });
    resize({ height: 600 });
    scrollEvent(430);
    resize({ height: 700 });
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 700, behavior: "instant" });
    resize({ height: 800 });
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 800, behavior: "smooth" });
  });

  test("content shrinking does not disengage, even if it regrows before the scroll event", () => {
    const onStickChange = vi.fn();
    mount({ stickToBottom: true, onStickChange });
    resize({ height: 300 });
    scrollEvent();
    resize({ height: 200 });
    layout.height = 600;
    scrollEvent();
    expect(onStickChange).not.toHaveBeenCalled();
  });

  test("content shrinking to the reading position re-engages without a scroll event", () => {
    const onStickChange = vi.fn();
    mount({ stickToBottom: true, onStickChange });
    scrollEvent(100);
    resize({ height: 200 });
    expect(onStickChange.mock.calls).toEqual([[false], [true]]);
  });

  // Under a display:none ancestor every size reads 0; browsers may or may not keep the offset.
  const hide = () => resize({ height: 0, client: 0 });
  const show = (height: number, top: number) => {
    Object.assign(layout, { height, client: 100, top });
    scrollEvent();
    resize();
  };

  test.each([
    ["kept", 100],
    ["lost", 0],
  ])("keeps a reader disengaged through hiding when the offset is %s", (_, top) => {
    const onStickChange = vi.fn();
    mount({ stickToBottom: true, onStickChange });
    scrollEvent(100);
    scrollTo.mockClear();
    hide();
    scrollEvent();
    show(600, top);
    expect(onStickChange.mock.calls).toEqual([[false]]);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  test("returns a following log to the bottom instantly when shown again", () => {
    const onStickChange = vi.fn();
    mount({ stickToBottom: true, onStickChange });
    scrollTo.mockClear();
    hide();
    expect(scrollTo).not.toHaveBeenCalled();
    show(600, 0);
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 600, behavior: "instant" });
    expect(onStickChange).not.toHaveBeenCalled();
  });

  test("follows instantly under reduced motion", () => {
    reducedMotion = true;
    mount({ stickToBottom: true });
    resize({ height: 600 });
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 600, behavior: "instant" });
  });

  test("turns off scroll anchoring only while following", () => {
    mount({ stickToBottom: true });
    expect(region().style.overflowAnchor).toBe("none");
    scrollEvent(100);
    expect(region().style.overflowAnchor).toBe("");
  });

  // Re-suspending hides the children and re-runs their layout effects on reveal.
  function Suspends({ on }: { on?: Promise<never> | undefined }) {
    if (on) throw on;
    return null;
  }
  const suspendable = (onStickChange: (stuck: boolean) => void, on?: Promise<never>) => (
    <StrictMode>
      <Suspense fallback={<p>loading</p>}>
        <ScrollArea label="Log" stickToBottom onStickChange={onStickChange}>
          <p>row</p>
        </ScrollArea>
        <Suspends on={on} />
      </Suspense>
    </StrictMode>
  );

  test.each([
    ["far up", 100],
    ["5px up", 395],
  ])("leaves a reader %s in place across a Suspense re-suspend", (_, top) => {
    const onStickChange = vi.fn();
    const view = render(suspendable(onStickChange));
    scrollEvent(top);
    view.rerender(suspendable(onStickChange, new Promise<never>(() => {})));
    expect(screen.getByText("loading")).toBeVisible();
    scrollTo.mockClear();
    view.rerender(suspendable(onStickChange));
    expect(screen.queryByText("loading")).toBeNull();
    expect(region().scrollTop).toBe(top);
    expect(region().style.overflowAnchor).toBe("");
    resize({ height: 600 });
    expect(scrollTo).not.toHaveBeenCalled();
    expect(onStickChange.mock.calls).toEqual([[false]]);
  });

  test("keeps following after a Suspense re-suspend", () => {
    const onStickChange = vi.fn();
    const view = render(suspendable(onStickChange));
    view.rerender(suspendable(onStickChange, new Promise<never>(() => {})));
    layout.height = 600;
    view.rerender(suspendable(onStickChange));
    expect(region().scrollTop).toBe(500);
    expect(onStickChange).not.toHaveBeenCalled();
  });

  test("stops listening once turned off", () => {
    const onStickChange = vi.fn();
    const view = mount({ stickToBottom: true, onStickChange });
    view.update({ onStickChange });
    scrollEvent(100);
    expect(onStickChange).not.toHaveBeenCalled();
  });

  test("resumes within a few pixels of the end, not from further up", () => {
    const onStickChange = vi.fn();
    mount({ stickToBottom: true, onStickChange });
    scrollEvent(100);
    scrollEvent(380);
    expect(onStickChange.mock.calls).toEqual([[false]]);
    scrollEvent(395);
    expect(onStickChange.mock.calls).toEqual([[false], [true]]);
  });

  test("positions instantly when first shown after mounting hidden", () => {
    Object.assign(layout, { height: 0, client: 0 });
    mount({ stickToBottom: true });
    resize({ height: 500, client: 100 });
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 500, behavior: "instant" });
  });

  test("keeps observers across callback changes and releases them when turned off or unmounted", () => {
    const first = vi.fn();
    const second = vi.fn();
    const view = mount({ stickToBottom: true, onStickChange: first });
    const [observer] = followers();
    view.update({ stickToBottom: true, onStickChange: second });
    expect(followers()).toEqual([observer]);
    scrollEvent(100);
    expect(first).not.toHaveBeenCalled();
    expect(second.mock.calls).toEqual([[false]]);

    view.update({ onStickChange: second });
    expect(followers()).toHaveLength(0);
    expect(region().style.overflowAnchor).toBe("");

    view.update({ stickToBottom: true, onStickChange: second });
    expect(region().scrollTop).toBe(400);
    expect(second.mock.calls).toEqual([[false], [true]]);

    const viewport = region();
    expect(viewport.style.overflowAnchor).toBe("none");
    view.unmount();
    expect(viewport.style.overflowAnchor).toBe("");
    expect(observers.size).toBe(0);
  });
});
