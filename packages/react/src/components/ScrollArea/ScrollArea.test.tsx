import { act, render, screen, within } from "@testing-library/react";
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
  let host: HTMLElement = document.body;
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
    host = document.body;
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
    Reflect.deleteProperty(document, "elementsFromPoint");
    for (const key of ["scrollHeight", "clientHeight", "scrollTop", "scrollTo"]) {
      Reflect.deleteProperty(HTMLElement.prototype, key);
    }
  });

  const region = () => within(host).getByRole("region", { name: "Log" });
  function mount(
    props: { stickToBottom?: boolean; onStickChange?: (stuck: boolean) => void },
    children: ReactNode = <p>row</p>,
  ) {
    const view = (next: typeof props) => (
      <ScrollArea label="Log" {...next}>
        {children}
      </ScrollArea>
    );
    const result = render(view(props), host === document.body ? {} : { container: host });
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

  /** Puts `row` at the middle of the view, starting at `start()` in content coordinates. */
  function showRow(row: Element, start: () => number, height = 20, viewTop = 0) {
    vi.spyOn(region(), "getBoundingClientRect").mockReturnValue(new DOMRect(0, viewTop, 100, 100));
    vi.spyOn(row, "getBoundingClientRect").mockImplementation(() =>
      row.isConnected
        ? new DOMRect(0, viewTop + start() - region().scrollTop, 100, height)
        : new DOMRect(),
    );
    Object.defineProperty(document, "elementsFromPoint", {
      configurable: true,
      value: () => [row, region().firstElementChild, region()],
    });
  }
  const paused = [[false]];
  const resumed = [[false], [true]];
  function mountPaused(at = 100, children?: ReactNode) {
    const onStickChange = vi.fn();
    mount({ stickToBottom: true, onStickChange }, children);
    showRow(screen.getByText("row"), () => 150);
    scrollEvent(at);
    expect(onStickChange.mock.calls).toEqual(paused);
    return onStickChange;
  }

  test.each([
    ["a short row", 100, 520],
    ["a row taller than the gap left behind", 390, 560],
    ["a row exactly as tall as the gap", 390, 510],
  ])("resumes when %s lands before the scroll event for reaching the end", (_, from, height) => {
    const onStickChange = mountPaused(from);
    layout.height = height;
    scrollEvent(400);
    expect(onStickChange.mock.calls).toEqual(resumed);
    // A capped log never resizes, so resuming itself has to catch up.
    expect(scrollTo).toHaveBeenLastCalledWith({ top: height, behavior: "smooth" });
  });

  test("resumes at the end the reader set out for, not one pixel sooner than the threshold", () => {
    const onStickChange = mountPaused(100);
    layout.height = 700;
    scrollEvent(300);
    scrollEvent(391);
    expect(onStickChange.mock.calls).toEqual(paused);
    scrollEvent(392);
    expect(onStickChange.mock.calls).toEqual(resumed);
  });

  test("resumes at the end of one glide while rows keep landing", () => {
    const onStickChange = mountPaused(100);
    for (const top of [200, 300, 400]) {
      layout.height += 60;
      scrollEvent(top);
    }
    expect(onStickChange.mock.calls).toEqual(resumed);
  });

  test("measures from the newest end once the reader has rested", () => {
    const now = vi.spyOn(performance, "now").mockReturnValue(1000);
    const onStickChange = mountPaused(100);
    layout.height = 2000;
    now.mockReturnValue(2000);
    scrollEvent(250);
    now.mockReturnValue(3000);
    scrollEvent(450);
    expect(onStickChange.mock.calls).toEqual(paused);
  });

  test("turning back starts the way down again", () => {
    const onStickChange = mountPaused(100);
    layout.height = 700;
    scrollEvent(350);
    scrollEvent(300);
    scrollEvent(400);
    expect(onStickChange.mock.calls).toEqual(paused);
  });

  // The cap drops a row above, so anchoring lowers the offset by the height just appended.
  test("resumes when a capped log trims and appends before the scroll event of a jump", () => {
    const onStickChange = mountPaused(100);
    showRow(screen.getByText("row"), () => 130);
    scrollEvent(380);
    expect(onStickChange.mock.calls).toEqual(resumed);
  });

  test("stays disengaged when content below collapses as more lands", () => {
    const onStickChange = mountPaused(200);
    layout.height = 330;
    scrollEvent(210);
    layout.height = 900;
    scrollEvent(215);
    scrollEvent(205);
    expect(onStickChange.mock.calls).toEqual(paused);
  });

  // Scroll anchoring moves the offset by what was added above, so no row moves on screen.
  test.each([500, 500.3])("stays disengaged when history prepends above (offset %d)", (top) => {
    const onStickChange = mountPaused(100);
    showRow(screen.getByText("row"), () => 550);
    layout.height = 900;
    scrollEvent(top);
    expect(onStickChange.mock.calls).toEqual(paused);
  });

  /** Answers with the row only where `hit` says it is drawn. */
  function drawRowAt(hit: (y: number) => boolean) {
    const stack = [screen.getByText("row"), region().firstElementChild, region()];
    Object.defineProperty(document, "elementsFromPoint", {
      configurable: true,
      value: (_: number, y: number) => (hit(y) ? stack : stack.slice(1)),
    });
  }
  /** Replays a jump whose rows turned over before its scroll event. */
  function jumpInCappedLog(onStickChange: ReturnType<typeof vi.fn>, viewTop = 0) {
    // Two steps up, so the movement starts after the caller's layout is in place.
    scrollEvent(99);
    scrollEvent(98);
    showRow(screen.getByText("row"), () => 130, 20, viewTop);
    scrollEvent(380);
    expect(onStickChange.mock.calls).toEqual(resumed);
  }

  test.each([25, 40, 60, 75])(
    "finds the row at %d%% when the middle of the view is a gap",
    (at) => {
      const onStickChange = mountPaused(100);
      drawRowAt((y) => Math.abs(y - at) < 5);
      jumpInCappedLog(onStickChange);
    },
  );

  test.each([
    ["below", window.innerHeight - 10, (y: number) => y < window.innerHeight],
    ["above", -90, (y: number) => y >= 0],
  ])("finds a row when most of the view is %s the window", (_, viewTop, hit) => {
    const onStickChange = mountPaused(100);
    showRow(screen.getByText("row"), () => 150, 20, viewTop);
    drawRowAt((y) => hit(y) && y < viewTop + 100 && y > viewTop);
    jumpInCappedLog(onStickChange, viewTop);
  });

  test.each(["auto", "hidden", "clip", "visible"] as const)(
    "sees through a wrapper with overflow %s",
    (overflowY) => {
      const onStickChange = mountPaused(
        100,
        <div data-testid="wrapper" style={{ overflowY }}>
          <p>row</p>
        </div>,
      );
      const wrapper = screen.getByTestId("wrapper");
      // Clipped and visible overflow never scroll; text overhanging the others barely does.
      const scrollHeight = overflowY === "clip" || overflowY === "visible" ? 900 : 508;
      Object.defineProperties(wrapper, {
        clientHeight: { value: 500 },
        scrollHeight: { value: scrollHeight },
      });
      vi.spyOn(wrapper, "getBoundingClientRect").mockImplementation(
        () => new DOMRect(0, -region().scrollTop, 100, 500),
      );
      jumpInCappedLog(onStickChange);
    },
  );

  test("finds rows inside a shadow root", () => {
    const shadow = document.body.appendChild(document.createElement("div"));
    const root = shadow.attachShadow({ mode: "open" });
    host = root.appendChild(document.createElement("div"));
    const onStickChange = vi.fn();
    mount({ stickToBottom: true, onStickChange });
    const row = within(host).getByText("row");
    showRow(row, () => 150);
    Object.defineProperties(root, {
      elementsFromPoint: { value: () => [row, region().firstElementChild, region()] },
    });
    // From outside, everything in the tree is just its host.
    Object.defineProperty(document, "elementsFromPoint", {
      configurable: true,
      value: () => [shadow],
    });
    scrollEvent(100);
    vi.spyOn(row, "getBoundingClientRect").mockImplementation(
      () => new DOMRect(0, 130 - region().scrollTop, 100, 20),
    );
    scrollEvent(380);
    expect(onStickChange.mock.calls).toEqual(resumed);
    shadow.remove();
  });

  /** Queues animation frames until `run`. */
  function holdFrames() {
    const queue = new Map<number, FrameRequestCallback>();
    let last = 0;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      queue.set(++last, callback);
      return last;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => queue.delete(id));
    const run = () => {
      const due = [...queue.values()];
      queue.clear();
      for (const callback of due) callback(0);
    };
    return { queue, run };
  }
  const edits: [string, (row: HTMLElement) => void][] = [
    ["a new row", (row) => row.after(document.createElement("p"))],
    ["a new element inside a row", (row) => row.append(document.createElement("b"))],
    ["grown text", (row) => (row.firstChild as Text).appendData("new")],
  ];

  // Without scroll anchoring, a turnover moves rows while the reader stays put.
  test.each(edits.flatMap(([name, edit]) => [180, 195].map((top) => [name, top, edit] as const)))(
    "reads the rows again after %s, before a scroll to %d",
    async (_, top, edit) => {
      const frames = holdFrames();
      const onStickChange = mountPaused(190);
      const row = screen.getByText("row");
      for (const start of [-300, -900]) {
        edit(row);
        await Promise.resolve();
        const first = [...frames.queue.keys()];
        expect(first).toHaveLength(1);
        // A stream that edits in every frame must not keep putting the check off.
        edit(row);
        await Promise.resolve();
        expect([...frames.queue.keys()]).toEqual(first);
        showRow(row, () => start);
        frames.run();
      }
      scrollEvent(top);
      expect(onStickChange.mock.calls).toEqual(paused);
    },
  );

  test("stops reading edits once turned off", async () => {
    const frames = holdFrames();
    const view = mount({ stickToBottom: true });
    const edit = async () => {
      screen.getByText("row").after("more");
      await Promise.resolve();
    };
    for (const pending of [1, 0]) {
      view.update({ stickToBottom: true });
      scrollEvent(400);
      scrollEvent(100);
      if (pending) await edit();
      expect(frames.queue.size).toBe(pending);
      view.update({ stickToBottom: false });
      await edit();
      expect(frames.queue.size).toBe(0);
    }
  });

  test("ignores the page moving the whole area", () => {
    const onStickChange = mountPaused(100);
    showRow(screen.getByText("row"), () => 150, 20, -400);
    scrollEvent(101);
    expect(onStickChange.mock.calls).toEqual(paused);
  });

  test.each([
    [150, resumed],
    [151, paused],
  ])("events %d ms apart are one movement or two", (apart, calls) => {
    const now = vi.spyOn(performance, "now").mockReturnValue(1000);
    const onStickChange = mountPaused(100);
    // Three steps, so the pause is measured from the last one and not the first.
    for (const top of [200, 300, 400]) {
      layout.height += 60;
      now.mockReturnValue(now() + apart);
      scrollEvent(top);
    }
    expect(onStickChange.mock.calls).toEqual(calls);
  });

  test("pausing again starts a new movement", () => {
    vi.spyOn(performance, "now").mockReturnValue(1000);
    const onStickChange = mountPaused(100);
    layout.height = 510;
    scrollEvent(400);
    scrollEvent(200);
    layout.height = 900;
    scrollEvent(210);
    expect(onStickChange.mock.calls).toEqual([...resumed, [false]]);
  });

  // Anchoring is off at the very top, so trimmed rows slide up under a still reader.
  test("stays disengaged at the top of a log that turned over", () => {
    const onStickChange = mountPaused(0);
    showRow(screen.getByText("row"), () => -300);
    scrollEvent(20);
    expect(onStickChange.mock.calls).toEqual(paused);
  });

  // Without scroll anchoring, trimming moves rows up while the reader stays put.
  test("stays disengaged when rows move but the offset does not", () => {
    const onStickChange = mountPaused(390);
    showRow(screen.getByText("row"), () => 130);
    scrollEvent();
    expect(onStickChange.mock.calls).toEqual(paused);
  });

  test("ignores scrolling inside a nested scroller", () => {
    const onStickChange = mountPaused(
      300,
      <div data-testid="code" style={{ overflowY: "auto" }}>
        <p>row</p>
      </div>,
    );
    vi.spyOn(screen.getByTestId("code"), "getBoundingClientRect").mockImplementation(
      () => new DOMRect(0, 320 - region().scrollTop, 100, 60),
    );
    scrollEvent(290);
    showRow(screen.getByText("row"), () => -300);
    scrollEvent(305);
    expect(onStickChange.mock.calls).toEqual(paused);
  });

  // No single row to go by: count the offset only when it brought the end closer.
  test.each([
    ["is gone", (row: Element) => row.remove()],
    ["is taller than the view", (row: Element) => showRow(row, () => 0, 500)],
    ["has no height", (row: Element) => showRow(row, () => 0, 0)],
    ["is sticky", (row: Element) => (row as HTMLElement).style.setProperty("position", "sticky")],
    ["is fixed", (row: Element) => (row as HTMLElement).style.setProperty("position", "fixed")],
  ])("falls back to the offset when the row %s", (_, change) => {
    for (const [height, top, calls] of [
      [520, 400, resumed],
      [900, 500, paused],
    ] as const) {
      layout = { height: 500, client: 100, top: 0 };
      const onStickChange = vi.fn();
      const view = mount({ stickToBottom: true, onStickChange });
      showRow(screen.getByText("row"), () => 150);
      scrollEvent(110);
      change(screen.getByText("row"));
      scrollEvent(100);
      layout.height = height;
      scrollEvent(top);
      expect(onStickChange.mock.calls).toEqual(calls);
      view.unmount();
    }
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
