import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Composer } from "./Composer";
import { Root, useChatContext } from "./Root";
import { useReader } from "./useReader";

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

function triggerResize(target: Element) {
  for (const record of observers) {
    if (record.targets.has(target)) {
      record.callback([], {} as ResizeObserver);
    }
  }
}

function mockBoxMetrics(
  el: HTMLElement,
  metrics: {
    clientHeight?: number;
    clientWidth?: number;
    scrollHeight?: number;
    offsetHeight?: number;
  },
) {
  for (const [key, value] of Object.entries(metrics)) {
    if (value !== undefined) {
      Object.defineProperty(el, key, { value, configurable: true });
    }
  }
}

function mockRect(el: Element, top: number, height: number) {
  Object.defineProperty(el, "getBoundingClientRect", {
    value: () => ({
      top,
      bottom: top + height,
      left: 0,
      right: 400,
      width: 400,
      height,
      x: 0,
      y: top,
      toJSON: () => ({}),
    }),
    configurable: true,
  });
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

function ReaderView<T extends { readonly id: string }>(p: {
  readonly items: readonly T[];
  readonly renderItem: (item: T) => React.ReactNode;
}) {
  const chat = useChatContext();
  const reader = useReader();
  const lastKey = p.items.length > 0 ? (p.items[p.items.length - 1]?.id ?? null) : null;
  const prevLastKey = useRef<string | null>(lastKey);
  useLayoutEffect(() => {
    const appended =
      prevLastKey.current !== null && lastKey !== null && lastKey !== prevLastKey.current;
    prevLastKey.current = lastKey;
    reader.notifyItems(p.items.length > 0, appended);
  }, [p.items, lastKey, reader.notifyItems]);
  useEffect(() => chat?.subscribeSent?.(reader.follow), [chat, reader.follow]);

  return (
    <div className="kb-chat-view">
      <section ref={reader.scrollerRef} className="kb-chat-scroll" aria-label="Conversation">
        <div className="kb-chat-extent">
          <div ref={reader.contentRef} className="kb-chat-thread">
            {p.items.map((item) => (
              <div key={item.id} className="kb-chat-turn">
                {p.renderItem(item)}
              </div>
            ))}
          </div>
        </div>
      </section>
      <div className="kb-chat-jump" data-shown={reader.jump !== "hidden"}>
        <button type="button" onClick={reader.follow}>
          {reader.jump === "latest" ? "Jump to latest" : "Jump to new replies"}
        </button>
      </div>
    </div>
  );
}

describe("useReader", () => {
  test("AC-003: sending from further up brings the sent message into view and follows its answer, while failed or queued sends do not", () => {
    interface Entry {
      readonly id: string;
      readonly role: "question" | "answer";
      readonly text: string;
    }
    let addAnswer: ((text: string) => void) | null = null;
    let failNext = false;

    function Harness({ running = false }: { running?: boolean }) {
      const [items, setItems] = useState<readonly Entry[]>([
        { id: "q1", role: "question", text: "First question" },
        { id: "a1", role: "answer", text: "First answer" },
      ]);
      addAnswer = (text: string) =>
        setItems((prev) => [...prev, { id: `a-${prev.length + 1}`, role: "answer", text }]);

      return (
        <Root>
          <ReaderView items={items} renderItem={(m) => <p>{m.text}</p>} />
          <Composer
            running={running}
            onQueue={() => ({ status: "ok" })}
            onSend={(payload) => {
              if (failNext) return { status: "failed" as const };
              setItems((prev) => [
                ...prev,
                { id: `q-${prev.length + 1}`, role: "question", text: payload.text },
              ]);
              return { status: "ok" as const };
            }}
          />
        </Root>
      );
    }

    const view = render(<Harness />);
    const scroller = view.getByRole("region", { name: "Conversation" });
    const thread = scroller.querySelector<HTMLElement>(".kb-chat-thread") as HTMLElement;
    const field = view.getByRole("textbox", { name: "Message" });

    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1000 });
    mockBoxMetrics(thread, { offsetHeight: 1000 });
    act(() => {
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(700);

    // Reader scrolls up away from the end.
    scroller.scrollTop = 200;
    act(() => {
      fireEvent.wheel(scroller, { deltaY: -140 });
      fireEvent.scroll(scroller);
    });
    expect(scroller.scrollTop).toBe(200);

    // Failed send must NOT yank the reader away.
    failNext = true;
    act(() => {
      fireEvent.input(field, { target: { value: "Will fail" } });
    });
    act(() => {
      fireEvent.click(view.getByRole("button", { name: "Send" }));
    });
    expect(scroller.scrollTop).toBe(200);

    // Queued message during a run must NOT yank the reader away.
    failNext = false;
    view.rerender(<Harness running />);
    act(() => {
      fireEvent.input(field, { target: { value: "Queued note" } });
    });
    act(() => {
      fireEvent.click(view.getByRole("button", { name: "Queue" }));
    });
    expect(scroller.scrollTop).toBe(200);

    // Successful send from further up brings sent message into view and resumes following.
    view.rerender(<Harness running={false} />);
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1200 });
    mockBoxMetrics(thread, { offsetHeight: 1200 });
    act(() => {
      fireEvent.input(field, { target: { value: "Follow-up question" } });
    });
    act(() => {
      fireEvent.click(view.getByRole("button", { name: "Send" }));
    });
    expect(scroller.style.getPropertyValue("--kb-chat-held")).toBe("0px");
    expect(scroller.scrollTop).toBe(900);

    // Subsequent streaming answer is followed automatically.
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1450 });
    mockBoxMetrics(thread, { offsetHeight: 1450 });
    act(() => {
      addAnswer?.("Streaming reply");
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(1150);
  });

  test("AC-001: 12px upward wheel holds place with WebKit integer scrollTop rounding and absorbs layout rebound while following", () => {
    const items = [
      { id: "1", text: "Turn 1" },
      { id: "2", text: "Turn 2" },
    ];
    const view = render(<ReaderView items={items} renderItem={(m) => <p>{m.text}</p>} />);
    const scroller = view.getByRole("region", { name: "Conversation" });
    const thread = scroller.querySelector<HTMLElement>(".kb-chat-thread") as HTMLElement;
    const turns = [...thread.children] as HTMLElement[];

    // Emulate WebKit integer-rounded scrollTop.
    let rawScrollTop = 0;
    Object.defineProperty(scroller, "scrollTop", {
      get: () => rawScrollTop,
      set: (v: number) => {
        rawScrollTop = Math.max(0, Math.round(v));
      },
      configurable: true,
    });

    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1000 });
    mockBoxMetrics(thread, { offsetHeight: 1000 });
    mockRect(scroller, 0, 300);
    mockRect(thread, -700, 1000);
    mockRect(turns[0] as HTMLElement, -700, 500);
    mockRect(turns[1] as HTMLElement, -200, 500);
    act(() => {
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(700);

    // WebKit layout rebound while following (body.offsetHeight changed before ResizeObserver):
    // must restore scrollTop and remain following instead of disengaging.
    mockBoxMetrics(thread, { offsetHeight: 1040 });
    rawScrollTop = 680;
    act(() => {
      fireEvent.scroll(scroller);
    });
    expect(scroller.scrollTop).toBe(700);

    // Sync to new height while still following.
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1040 });
    act(() => {
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(740);

    // Reader wheels up by 12px.
    act(() => {
      fireEvent.wheel(scroller, { deltaY: -12 });
    });
    rawScrollTop = 728;
    mockRect(thread, -728, 1040);
    mockRect(turns[1] as HTMLElement, -228, 540);
    act(() => {
      fireEvent.scroll(scroller);
    });
    expect(scroller.style.getPropertyValue("--kb-chat-held")).toBe("1028px");

    // Content above shifts by +40.6px (rounded to +41 by WebKit): subsequent scroll event must not
    // misread the 0.4px rounding delta as user scrolling down to resume following.
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1081 });
    mockBoxMetrics(thread, { offsetHeight: 1081 });
    mockRect(turns[1] as HTMLElement, -228 + 40.6, 540);
    act(() => {
      triggerResize(thread);
      fireEvent.scroll(scroller);
    });
    expect(scroller.scrollTop).toBe(769);

    // Reply grows below: reader stays paused at 769 (not pulled to bottom 881).
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1181 });
    mockBoxMetrics(thread, { offsetHeight: 1181 });
    act(() => {
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(769);
  });

  test("AC-001/AC-002: touch swipe up and scrollbar pointerdown disengage following; finishing answer never pulls reader away", () => {
    const view = render(
      <ReaderView
        items={[
          { id: "1", text: "Q1" },
          { id: "2", text: "A1", busy: true },
        ]}
        renderItem={(m) => <article aria-busy={m.busy}>{m.text}</article>}
      />,
    );
    const scroller = view.getByRole("region", { name: "Conversation" });
    const thread = scroller.querySelector<HTMLElement>(".kb-chat-thread") as HTMLElement;
    mockBoxMetrics(scroller, { clientHeight: 300, clientWidth: 400, scrollHeight: 900 });
    mockBoxMetrics(thread, { offsetHeight: 900 });
    act(() => {
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(600);

    // Touch swipe down (scrolling content up) disengages following.
    act(() => {
      fireEvent.touchStart(scroller, { touches: [{ clientY: 100 }] });
      fireEvent.touchMove(scroller, { touches: [{ clientY: 112 }] });
    });
    mockBoxMetrics(scroller, { clientHeight: 300, clientWidth: 400, scrollHeight: 1050 });
    mockBoxMetrics(thread, { offsetHeight: 1050 });
    act(() => {
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(600);

    // Finishing the answer (aria-busy removed) never pulls the reader to the end.
    view.rerender(
      <ReaderView
        items={[
          { id: "1", text: "Q1" },
          { id: "2", text: "A1", busy: false },
        ]}
        renderItem={(m) => <article aria-busy={m.busy || undefined}>{m.text}</article>}
      />,
    );
    expect(scroller.scrollTop).toBe(600);

    // Resume via Jump, then disengage via scrollbar pointerdown (offsetX > clientWidth).
    act(() => {
      fireEvent.click(view.getByRole("button", { name: "Jump to new replies" }));
    });
    expect(scroller.scrollTop).toBe(750);

    const pd = new Event("pointerdown", { bubbles: true });
    Object.defineProperty(pd, "offsetX", { value: 408 });
    act(() => {
      scroller.dispatchEvent(pd);
    });
    mockBoxMetrics(scroller, { clientHeight: 300, clientWidth: 400, scrollHeight: 1200 });
    mockBoxMetrics(thread, { offsetHeight: 1200 });
    act(() => {
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(750);
    expect(typeof useReader).toBe("function");
  });

  test("AC-001/AC-002: stops once at short question or first line for tall streaming answer, holds on growth, and Jump goes to end without re-stopping", () => {
    const view = render(
      <ReaderView
        items={[
          { id: "q1", text: "Short question", role: "question" as const },
          { id: "a1", text: "Long streaming answer", role: "answer" as const, busy: true },
        ]}
        renderItem={(m) => (
          <article data-role={m.role} aria-busy={m.busy || undefined}>
            {m.text}
          </article>
        )}
      />,
    );
    const scroller = view.getByRole("region", { name: "Conversation" });
    const thread = scroller.querySelector<HTMLElement>(".kb-chat-thread") as HTMLElement;
    const [qTurn, aTurn] = [...thread.children] as HTMLElement[];

    // Short question (80px < 40% of 300px view) directly above a 450px streaming answer.
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 830 });
    mockBoxMetrics(thread, { offsetHeight: 830 });
    mockRect(scroller, 0, 300);
    mockRect(thread, 0, 830);
    mockRect(qTurn as HTMLElement, 300, 80);
    mockRect(aTurn as HTMLElement, 380, 450);
    scroller.scrollTop = 0;

    act(() => {
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(300);
    expect(view.container.querySelector(".kb-chat-jump")?.getAttribute("data-shown")).toBe("true");

    // More chunks stream into the same answer: reader stays held at 300.
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1030 });
    mockBoxMetrics(thread, { offsetHeight: 1030 });
    mockRect(thread, -300, 1030);
    mockRect(qTurn as HTMLElement, 0, 80);
    mockRect(aTurn as HTMLElement, 80, 650);
    act(() => {
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(300);

    // Jump goes to the end and hides Jump.
    act(() => {
      fireEvent.click(view.getByRole("button", { name: "Jump to new replies" }));
    });
    expect(scroller.scrollTop).toBe(730);
    expect(view.container.querySelector(".kb-chat-jump")?.getAttribute("data-shown")).toBe("false");

    // Further streaming on the same answer keeps following and does not stop a second time.
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1230 });
    mockBoxMetrics(thread, { offsetHeight: 1230 });
    mockRect(thread, -730, 1230);
    mockRect(qTurn as HTMLElement, -430, 80);
    mockRect(aTurn as HTMLElement, -350, 850);
    act(() => {
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(930);
    expect(view.container.querySelector(".kb-chat-jump")?.getAttribute("data-shown")).toBe("false");
  });

  test("AC-001: tall question (>= 40% of view) stops at the answer's first line instead of the question", () => {
    const view = render(
      <ReaderView
        items={[
          { id: "q1", text: "Tall question", role: "question" as const },
          { id: "a1", text: "Long streaming answer", role: "answer" as const, busy: true },
        ]}
        renderItem={(m) => (
          <article data-role={m.role} aria-busy={m.busy || undefined}>
            {m.text}
          </article>
        )}
      />,
    );
    const scroller = view.getByRole("region", { name: "Conversation" });
    const thread = scroller.querySelector<HTMLElement>(".kb-chat-thread") as HTMLElement;
    const [qTurn, aTurn] = [...thread.children] as HTMLElement[];

    // Tall question: 150px gap between tops (>= 40% of 300px = 120px).
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 950 });
    mockBoxMetrics(thread, { offsetHeight: 950 });
    mockRect(scroller, 0, 300);
    mockRect(thread, 0, 950);
    mockRect(qTurn as HTMLElement, 200, 140);
    mockRect(aTurn as HTMLElement, 350, 600);
    scroller.scrollTop = 0;

    act(() => {
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(338);
    expect(view.container.querySelector(".kb-chat-jump")?.getAttribute("data-shown")).toBe("true");
  });

  test("AC-002: clicking Jump while scrolled up during an already-tall streaming answer goes straight to the end", () => {
    const view = render(
      <ReaderView
        items={[
          { id: "q1", text: "Short question", role: "question" as const },
          { id: "a1", text: "Streaming answer", role: "answer" as const, busy: true },
        ]}
        renderItem={(m) => (
          <article data-role={m.role} aria-busy={m.busy || undefined}>
            {m.text}
          </article>
        )}
      />,
    );
    const scroller = view.getByRole("region", { name: "Conversation" });
    const thread = scroller.querySelector<HTMLElement>(".kb-chat-thread") as HTMLElement;
    const [qTurn, aTurn] = [...thread.children] as HTMLElement[];

    // Start short while following at bottom.
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 600 });
    mockBoxMetrics(thread, { offsetHeight: 600 });
    mockRect(scroller, 0, 300);
    mockRect(thread, 0, 600);
    mockRect(qTurn as HTMLElement, 360, 60);
    mockRect(aTurn as HTMLElement, 420, 180);
    act(() => {
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(300);

    // Reader wheels up before the answer becomes tall.
    scroller.scrollTop = 50;
    act(() => {
      fireEvent.wheel(scroller, { deltaY: -120 });
      fireEvent.scroll(scroller);
    });
    expect(scroller.scrollTop).toBe(50);

    // Answer grows taller than the viewport while reader is scrolled up.
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1020 });
    mockBoxMetrics(thread, { offsetHeight: 1020 });
    mockRect(thread, -50, 1020);
    mockRect(qTurn as HTMLElement, 310, 60);
    mockRect(aTurn as HTMLElement, 370, 600);
    act(() => {
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(50);

    // Clicking Jump must go straight to the end (720), not pause at 360.
    act(() => {
      fireEvent.click(view.getByRole("button", { name: "Jump to new replies" }));
    });
    expect(scroller.scrollTop).toBe(720);
    expect(view.container.querySelector(".kb-chat-jump")?.getAttribute("data-shown")).toBe("false");
  });
});
