import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { type ChatItemRole, Thread } from "./Thread";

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
  metrics: { clientHeight?: number; scrollHeight?: number; offsetHeight?: number },
) {
  if (metrics.clientHeight !== undefined) {
    Object.defineProperty(el, "clientHeight", {
      value: metrics.clientHeight,
      configurable: true,
    });
  }
  if (metrics.scrollHeight !== undefined) {
    Object.defineProperty(el, "scrollHeight", {
      value: metrics.scrollHeight,
      configurable: true,
    });
  }
  if (metrics.offsetHeight !== undefined) {
    Object.defineProperty(el, "offsetHeight", {
      value: metrics.offsetHeight,
      configurable: true,
    });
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

interface Msg {
  readonly id: string;
  readonly text: string;
  readonly busy?: boolean;
  readonly role?: "question" | "answer";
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

describe("Thread", () => {
  test("renders standalone without Chat.Root and enforces single-writer transcript ownership (AC-001)", () => {
    const items: Msg[] = [
      { id: "1", text: "Hello" },
      { id: "2", text: "Hi there" },
    ];
    const view = render(
      <Thread items={items} getKey={(m) => m.id} renderItem={(m) => <p>{m.text}</p>} />,
    );

    const scroller = view.getByRole("region", { name: "Conversation" });
    expect(scroller.className).toContain("kb-chat-scroll");
    expect(scroller.getAttribute("tabindex")).toBe("0");
    expect(scroller.querySelector(".kb-chat-thread")).not.toBeNull();
    expect(view.getByText("Hello")).not.toBeNull();
    expect(view.getByText("Hi there")).not.toBeNull();

    // Mixed controlled + managed ownership is rejected at the API boundary.
    const consoleError = console.error;
    console.error = () => {};
    try {
      for (const mixedProp of [
        { defaultItems: items },
        { initialItems: items },
        { endpoint: "/api/chat" },
      ]) {
        expect(() =>
          render(
            <Thread
              items={items}
              getKey={(m: Msg) => m.id}
              renderItem={(m: Msg) => <p>{m.text}</p>}
              {...(mixedProp as Record<string, unknown>)}
            />,
          ),
        ).toThrow(/single-writer/i);
      }

      // Switching ownership across renders is rejected.
      expect(() =>
        view.rerender(
          <Thread
            {...({
              items: undefined,
              defaultItems: items,
              getKey: (m: Msg) => m.id,
              renderItem: (m: Msg) => <p>{m.text}</p>,
            } as unknown as Parameters<typeof Thread<Msg>>[0])}
          />,
        ),
      ).toThrow(/single-writer/i);
    } finally {
      console.error = consoleError;
    }
  });

  test("follows bottom when at end, stops on user scroll-up/wheel/key/fold, and shows contextual Jump button (AC-001)", () => {
    const initial: Msg[] = [
      { id: "1", text: "First" },
      { id: "2", text: "Second" },
    ];
    const view = render(
      <Thread
        items={initial}
        getKey={(m) => m.id}
        renderItem={(m) => (
          <div>
            <button type="button" aria-expanded="false">
              Details {m.id}
            </button>
            <p>{m.text}</p>
          </div>
        )}
      />,
    );

    const scroller = view.getByRole("region", { name: "Conversation" });
    const threadEl = scroller.querySelector<HTMLElement>(".kb-chat-thread");
    expect(threadEl).not.toBeNull();
    if (!threadEl) return;

    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1000 });
    mockBoxMetrics(threadEl, { offsetHeight: 1000 });
    mockRect(scroller, 0, 300);
    mockRect(threadEl, -700, 1000);
    scroller.scrollTop = 700;

    // Following at bottom: new content grows scrollHeight and auto-follows.
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1200 });
    mockBoxMetrics(threadEl, { offsetHeight: 1200 });
    act(() => {
      triggerResize(threadEl);
    });
    expect(scroller.scrollTop).toBe(900);

    const jumpWrap = view.container.querySelector<HTMLElement>(".kb-chat-jump");
    expect(jumpWrap?.getAttribute("data-shown")).toBe("false");

    // User scrolls up: stops following and shows "Jump to latest" when nothing new arrived yet.
    scroller.scrollTop = 400;
    act(() => {
      fireEvent.scroll(scroller);
    });
    expect(jumpWrap?.getAttribute("data-shown")).toBe("true");
    expect(jumpWrap?.textContent).toContain("Jump to latest");

    // New reply arrives while scrolled up: stays put (no scroll-jacking) and switches to "Jump to new replies".
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1400 });
    mockBoxMetrics(threadEl, { offsetHeight: 1400 });
    act(() => {
      triggerResize(threadEl);
    });
    expect(scroller.scrollTop).toBe(400);
    expect(jumpWrap?.textContent).toContain("Jump to new replies");

    // When latest needs review, Jump says "Jump to review".
    view.rerender(
      <Thread
        items={[...initial, { id: "3", text: "Review ready" }]}
        latestNeedsReview
        getKey={(m) => m.id}
        renderItem={(m) => (
          <div>
            <button type="button" aria-expanded="false">
              Details {m.id}
            </button>
            <p>{m.text}</p>
          </div>
        )}
      />,
    );
    expect(jumpWrap?.textContent).toContain("Jump to review");

    // Clicking Jump scrolls back to bottom and hides Jump button.
    const jumpButton = jumpWrap?.querySelector("button");
    expect(jumpButton).not.toBeNull();
    if (jumpButton) {
      act(() => {
        fireEvent.click(jumpButton);
      });
    }
    expect(scroller.scrollTop).toBe(1100);
    expect(jumpWrap?.getAttribute("data-shown")).toBe("false");

    // Opening a fold ([aria-expanded]) stops following so growing content doesn't jack scroll.
    act(() => {
      fireEvent.click(view.getByRole("button", { name: "Details 1" }));
    });
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1600 });
    mockBoxMetrics(threadEl, { offsetHeight: 1600 });
    act(() => {
      triggerResize(threadEl);
    });
    expect(scroller.scrollTop).toBe(1100);
    expect(jumpWrap?.getAttribute("data-shown")).toBe("true");

    // hideJump hides the Jump button explicitly (e.g. expanded composer).
    view.rerender(
      <Thread
        items={[...initial, { id: "3", text: "Review ready" }]}
        hideJump
        getKey={(m) => m.id}
        renderItem={(m) => <p>{m.text}</p>}
      />,
    );
    expect(jumpWrap?.getAttribute("data-shown")).toBe("false");

    // Clicking Jump re-engages following, then ArrowUp key on scroller disengages following.
    view.rerender(
      <Thread
        items={[...initial, { id: "3", text: "Review ready" }]}
        getKey={(m) => m.id}
        renderItem={(m) => <p>{m.text}</p>}
      />,
    );
    const jumpAgain = jumpWrap?.querySelector("button");
    expect(jumpAgain).not.toBeNull();
    if (jumpAgain) {
      act(() => {
        fireEvent.click(jumpAgain);
      });
    }
    expect(scroller.scrollTop).toBe(1300);
    act(() => {
      fireEvent.keyDown(scroller, { key: "ArrowUp" });
    });
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1750 });
    mockBoxMetrics(threadEl, { offsetHeight: 1750 });
    act(() => {
      triggerResize(threadEl);
    });
    expect(scroller.scrollTop).toBe(1300);
  });

  test("anchors scroll position on earlier-page loads and card resize, with earlier button states (AC-001)", () => {
    const onLoadEarlier = mock(() => {});
    const initial: Msg[] = [
      { id: "m2", text: "Message 2" },
      { id: "m3", text: "Message 3" },
    ];
    const view = render(
      <Thread
        items={initial}
        earlierStatus="idle"
        onLoadEarlier={onLoadEarlier}
        getKey={(m) => m.id}
        renderItem={(m) => <p data-msg={m.id}>{m.text}</p>}
      />,
    );

    const scroller = view.getByRole("region", { name: "Conversation" });
    const threadEl = scroller.querySelector<HTMLElement>(".kb-chat-thread");
    const turns = [...(threadEl?.children ?? [])] as HTMLElement[];
    const anchorTurn = turns.find((el) => el.dataset.kind !== "earlier");
    expect(threadEl).not.toBeNull();
    expect(anchorTurn).not.toBeNull();
    if (!threadEl || !anchorTurn) return;

    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 600 });
    mockBoxMetrics(threadEl, { offsetHeight: 600 });
    mockRect(scroller, 0, 300);
    mockRect(threadEl, 0, 600);
    mockRect(anchorTurn, 60, 100);
    scroller.scrollTop = 40;

    // Click "Show earlier messages" — holds anchor before invoking onLoadEarlier.
    const earlierBtn = view.getByRole("button", { name: "Show earlier messages" });
    expect(earlierBtn.getAttribute("data-variant")).toBe("ghost");
    expect(earlierBtn.getAttribute("data-size")).toBe("sm");
    act(() => {
      fireEvent.click(earlierBtn);
    });
    expect(onLoadEarlier).toHaveBeenCalledTimes(1);

    // Loading state renders disabled focusable "Loading".
    view.rerender(
      <Thread
        items={initial}
        earlierStatus="loading"
        onLoadEarlier={onLoadEarlier}
        getKey={(m) => m.id}
        renderItem={(m) => <p data-msg={m.id}>{m.text}</p>}
      />,
    );
    const loadingBtn = view.getByRole("button", { name: "Loading" });
    expect(loadingBtn.getAttribute("aria-disabled")).toBe("true");

    // Prepend earlier message shifting anchor down by +240px.
    const jumpWrap = view.container.querySelector<HTMLElement>(".kb-chat-jump");
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 840 });
    mockBoxMetrics(threadEl, { offsetHeight: 840 });
    mockRect(anchorTurn, 300, 100);
    view.rerender(
      <Thread
        items={[{ id: "m1", text: "Earlier 1" }, ...initial]}
        earlierStatus="idle"
        onLoadEarlier={onLoadEarlier}
        getKey={(m) => m.id}
        renderItem={(m) => <p data-msg={m.id}>{m.text}</p>}
      />,
    );
    act(() => {
      triggerResize(threadEl);
    });
    expect(scroller.scrollTop).toBe(280);
    // Growth above the anchor must NOT falsely flip Jump to "Jump to new replies".
    expect(jumpWrap?.textContent).toContain("Jump to latest");
    expect(jumpWrap?.textContent).not.toContain("Jump to new replies");

    // Card above resizes by +90px: ResizeObserver keeps anchor pinned and keeps "Jump to latest".
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 930 });
    mockBoxMetrics(threadEl, { offsetHeight: 930 });
    mockRect(anchorTurn, 390, 100);
    act(() => {
      triggerResize(threadEl);
    });
    expect(scroller.scrollTop).toBe(370);
    expect(jumpWrap?.textContent).toContain("Jump to latest");

    // Appending a new reply below while scrolled up flips Jump to "Jump to new replies".
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1080 });
    mockBoxMetrics(threadEl, { offsetHeight: 1080 });
    view.rerender(
      <Thread
        items={[{ id: "m1", text: "Earlier 1" }, ...initial, { id: "m4", text: "New reply" }]}
        earlierStatus="idle"
        onLoadEarlier={onLoadEarlier}
        getKey={(m) => m.id}
        renderItem={(m) => <p data-msg={m.id}>{m.text}</p>}
      />,
    );
    act(() => {
      triggerResize(threadEl);
    });
    expect(scroller.scrollTop).toBe(370);
    expect(jumpWrap?.textContent).toContain("Jump to new replies");

    // Error state renders "Couldn’t load. Try again" and retries on click.
    view.rerender(
      <Thread
        items={[{ id: "m1", text: "Earlier 1" }, ...initial]}
        earlierStatus="error"
        onLoadEarlier={onLoadEarlier}
        getKey={(m) => m.id}
        renderItem={(m) => <p data-msg={m.id}>{m.text}</p>}
      />,
    );
    const retryBtn = view.getByRole("button", { name: "Couldn’t load. Try again" });
    act(() => {
      fireEvent.click(retryBtn);
    });
    expect(onLoadEarlier).toHaveBeenCalledTimes(2);
  });

  test("stops at first line of a long aria-busy answer taller than the viewport (AC-001)", () => {
    const items: Msg[] = [
      { id: "q1", text: "Short question", role: "question" },
      { id: "a1", text: "Very long streaming answer...", busy: true, role: "answer" },
    ];
    const view = render(
      <Thread
        items={items}
        getKey={(m) => m.id}
        renderItem={(m) => (
          <article aria-busy={m.busy} data-role={m.role}>
            {m.text}
          </article>
        )}
      />,
    );

    const scroller = view.getByRole("region", { name: "Conversation" });
    const threadEl = scroller.querySelector<HTMLElement>(".kb-chat-thread");
    const turns = [...(threadEl?.children ?? [])] as HTMLElement[];
    const questionTurn = turns[0];
    const answerTurn = turns[1];
    expect(threadEl && questionTurn && answerTurn).toBeTruthy();
    if (!threadEl || !questionTurn || !answerTurn) return;

    // Viewport is 300px tall. Question starts at y=200 (height 60 -> < 40% of 300).
    // Answer starts at y=260 and grows to 900px tall (total scrollHeight = 1160 -> end = 860).
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1160 });
    mockBoxMetrics(threadEl, { offsetHeight: 1160 });
    mockRect(scroller, 0, 300);
    mockRect(threadEl, 0, 1160);
    mockRect(questionTurn, 200, 60);
    mockRect(answerTurn, 260, 900);
    scroller.scrollTop = 0;

    act(() => {
      triggerResize(threadEl);
    });

    // Stopped at question/first-line lead (200), NOT jumped to end (860).
    expect(scroller.scrollTop).toBe(200);
    const jumpWrap = view.container.querySelector<HTMLElement>(".kb-chat-jump");
    expect(jumpWrap?.getAttribute("data-shown")).toBe("true");
  });

  test("keeps following a short aria-busy answer that fits inside the viewport until it exceeds viewport height", () => {
    const items: Msg[] = [
      { id: "q1", text: "Short question", role: "question" },
      { id: "a1", text: "Short streaming reply", busy: true, role: "answer" },
    ];
    const view = render(
      <Thread
        items={items}
        getKey={(m) => m.id}
        renderItem={(m) => (
          <article aria-busy={m.busy} data-role={m.role}>
            {m.text}
          </article>
        )}
      />,
    );
    const scroller = view.getByRole("region", { name: "Conversation" });
    const threadEl = scroller.querySelector<HTMLElement>(".kb-chat-thread") as HTMLElement;
    const turns = [...threadEl.children] as HTMLElement[];
    const questionTurn = turns[0] as HTMLElement;
    const answerTurn = turns[1] as HTMLElement;

    // 300px viewport, 100px question at y=24, 200px answer at y=140, 32px bottom padding -> end=72.
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 372 });
    mockBoxMetrics(threadEl, { offsetHeight: 372 });
    mockRect(scroller, 0, 300);
    mockRect(threadEl, 0, 372);
    mockRect(questionTurn, 24, 100);
    mockRect(answerTurn, 140, 200);
    scroller.scrollTop = 0;

    act(() => {
      triggerResize(threadEl);
    });
    expect(scroller.scrollTop).toBe(72);
    const jumpWrap = view.container.querySelector<HTMLElement>(".kb-chat-jump");
    expect(jumpWrap?.getAttribute("data-shown")).toBe("false");

    // Once the same streaming answer exceeds the 300px viewport, pause at the short question lead.
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 522 });
    mockBoxMetrics(threadEl, { offsetHeight: 522 });
    mockRect(threadEl, -72, 522);
    mockRect(questionTurn, 24 - 72, 100);
    mockRect(answerTurn, 140 - 72, 350);
    act(() => {
      triggerResize(threadEl);
    });
    expect(scroller.scrollTop).toBe(24);
    expect(jumpWrap?.getAttribute("data-shown")).toBe("true");
  });

  test("ignores aria-busy controls inside earlier or latest turns when auto-following", () => {
    const items: Msg[] = [
      { id: "1", text: "Earlier card" },
      { id: "2", text: "Latest reply" },
    ];
    const view = render(
      <Thread
        items={items}
        getKey={(m) => m.id}
        renderItem={(m) => (
          <div>
            <p>{m.text}</p>
            <button type="button" aria-busy="true">
              Working
            </button>
          </div>
        )}
      />,
    );
    const scroller = view.getByRole("region", { name: "Conversation" });
    const threadEl = scroller.querySelector<HTMLElement>(".kb-chat-thread") as HTMLElement;
    const turns = [...threadEl.children] as HTMLElement[];
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1100 });
    mockBoxMetrics(threadEl, { offsetHeight: 1100 });
    mockRect(scroller, 0, 300);
    mockRect(threadEl, 0, 1100);
    mockRect(turns[0] as HTMLElement, 100, 120);
    mockRect(turns[1] as HTMLElement, 240, 860);
    scroller.scrollTop = 0;

    act(() => {
      triggerResize(threadEl);
    });

    // Busy buttons inside turns must not hijack following back to turn 1 or pause at turn 2.
    expect(scroller.scrollTop).toBe(800);

    // An earlier busy turn root must also not scroll backward once a newer turn is latest.
    view.rerender(
      <Thread
        items={items}
        getKey={(m) => m.id}
        renderItem={(m) =>
          m.id === "1" ? (
            <article aria-busy="true" data-role="answer">
              {m.text}
            </article>
          ) : (
            <button type="button" aria-busy="true">
              {m.text}
            </button>
          )
        }
      />,
    );
    scroller.scrollTop = 0;
    act(() => {
      triggerResize(threadEl);
    });
    expect(scroller.scrollTop).toBe(800);
  });

  test("handles history loading 400ms delay, history error with Try again, and empty state with up to 3 starters (AC-003)", async () => {
    const onRetryHistory = mock(() => {});
    const onSelectStarter = mock((_text: string) => {});

    // History loading: nothing for 400ms, never starters.
    const view = render(
      <Thread<Msg>
        items={[]}
        historyStatus="loading"
        welcome="Ask about your project"
        starters={["One", "Two", "Three", "Four"]}
        onSelectStarter={onSelectStarter}
        onRetryHistory={onRetryHistory}
        getKey={(m) => m.id}
        renderItem={(m) => <p>{m.text}</p>}
      />,
    );

    expect(view.queryByText("Loading the conversation")).toBeNull();
    expect(view.queryByText("Ask about your project")).toBeNull();
    expect(view.queryByRole("button", { name: "One" })).toBeNull();

    // After 400ms, centered "Loading the conversation" appears and starters stay hidden.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 430));
    });
    expect(view.getByText("Loading the conversation")).not.toBeNull();
    expect(view.queryByText("Ask about your project")).toBeNull();
    expect(view.queryByRole("button", { name: "One" })).toBeNull();

    // History error: shows message + secondary sm Try again, never empty state.
    view.rerender(
      <Thread<Msg>
        items={[]}
        historyStatus="error"
        welcome="Ask about your project"
        starters={["One", "Two", "Three", "Four"]}
        onSelectStarter={onSelectStarter}
        onRetryHistory={onRetryHistory}
        getKey={(m) => m.id}
        renderItem={(m) => <p>{m.text}</p>}
      />,
    );

    expect(view.getByText("Couldn’t load the conversation.")).not.toBeNull();
    expect(view.queryByText("Ask about your project")).toBeNull();
    const retry = view.getByRole("button", { name: "Try again" });
    expect(retry.getAttribute("data-variant")).toBe("secondary");
    expect(retry.getAttribute("data-size")).toBe("sm");
    fireEvent.click(retry);
    expect(onRetryHistory).toHaveBeenCalledTimes(1);

    // Idle empty state: welcome line + up to 3 starters.
    view.rerender(
      <Thread<Msg>
        items={[]}
        historyStatus="idle"
        welcome="Ask about your project"
        starters={["One", "Two", "Three", "Four"]}
        onSelectStarter={onSelectStarter}
        onRetryHistory={onRetryHistory}
        getKey={(m) => m.id}
        renderItem={(m) => <p>{m.text}</p>}
      />,
    );

    expect(view.getByText("Ask about your project")).not.toBeNull();
    expect(view.getByRole("button", { name: "One" })).not.toBeNull();
    expect(view.getByRole("button", { name: "Two" })).not.toBeNull();
    expect(view.getByRole("button", { name: "Three" })).not.toBeNull();
    expect(view.queryByRole("button", { name: "Four" })).toBeNull();

    fireEvent.click(view.getByRole("button", { name: "Two" }));
    expect(onSelectStarter).toHaveBeenCalledWith("Two");
  });

  test("mirrors valid item data-role onto .kb-chat-turn grid wrappers and defaults to other", () => {
    const items: { id: string; text: string; role?: string }[] = [
      { id: "1", text: "Plain item" },
      { id: "2", text: "Question item", role: "question" },
      { id: "3", text: "Answer item", role: "answer" },
      { id: "4", text: "Unknown role item", role: "invalid" },
    ];

    const view = render(
      <Thread
        items={items}
        getKey={(m) => m.id}
        renderItem={(m) =>
          m.role ? <article data-role={m.role}>{m.text}</article> : <p>{m.text}</p>
        }
      />,
    );

    const turns = [...view.container.querySelectorAll<HTMLElement>(".kb-chat-turn")];
    expect(turns.map((el) => el.getAttribute("data-role"))).toEqual([
      "other",
      "question",
      "answer",
      "other",
    ]);
  });

  test("preserves last visible size when hidden so closing narrow detail does not fake new replies", () => {
    const items: Msg[] = [
      { id: "1", text: "First" },
      { id: "2", text: "Second" },
    ];
    const view = render(
      <Thread items={items} getKey={(m) => m.id} renderItem={(m) => <p>{m.text}</p>} />,
    );
    const scroller = view.getByRole("region", { name: "Conversation" });
    const thread = scroller.querySelector<HTMLElement>(".kb-chat-thread") as HTMLElement;
    const setGeom = (clientHeight: number, scrollHeight: number, offsetHeight: number) => {
      Object.defineProperty(scroller, "clientHeight", { value: clientHeight, configurable: true });
      Object.defineProperty(scroller, "scrollHeight", { value: scrollHeight, configurable: true });
      Object.defineProperty(thread, "offsetHeight", { value: offsetHeight, configurable: true });
    };

    // Visible and scrolled up away from bottom -> shows "Jump to latest".
    setGeom(300, 900, 900);
    act(() => {
      triggerResize(thread);
    });
    scroller.scrollTop = 200;
    act(() => {
      fireEvent.wheel(scroller, { deltaY: -40 });
      fireEvent.scroll(scroller);
    });
    expect(view.getByRole("button", { name: "Jump to latest" })).not.toBeNull();

    // Narrow detail hides .kb-chat-main (display: none -> 0x0), then closes back to 300/900.
    setGeom(0, 0, 0);
    act(() => {
      triggerResize(thread);
    });
    setGeom(300, 900, 900);
    act(() => {
      triggerResize(thread);
    });
    expect(view.getByRole("button", { name: "Jump to latest" })).not.toBeNull();
    expect(view.queryByRole("button", { name: "Jump to new replies" })).toBeNull();

    // Real growth while hidden DOES flip to "Jump to new replies" when restored.
    setGeom(0, 0, 0);
    act(() => {
      triggerResize(thread);
    });
    setGeom(300, 1100, 1100);
    act(() => {
      triggerResize(thread);
    });
    expect(view.getByRole("button", { name: "Jump to new replies" })).not.toBeNull();
  });

  test("resumes following immediately when reader scrolls up and quickly returns to the bottom", () => {
    const items: Msg[] = [
      { id: "1", text: "First" },
      { id: "2", text: "Second" },
    ];
    const view = render(
      <Thread items={items} getKey={(m) => m.id} renderItem={(m) => <p>{m.text}</p>} />,
    );
    const scroller = view.getByRole("region", { name: "Conversation" });
    const thread = scroller.querySelector<HTMLElement>(".kb-chat-thread") as HTMLElement;
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 900 });
    mockBoxMetrics(thread, { offsetHeight: 900 });
    act(() => {
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(600);

    // Reader wheels up, then immediately returns to the bottom (< 250ms).
    act(() => {
      fireEvent.wheel(scroller, { deltaY: -40 });
    });
    scroller.scrollTop = 400;
    act(() => {
      fireEvent.scroll(scroller);
    });
    expect(view.getByRole("button", { name: "Jump to latest" })).not.toBeNull();

    scroller.scrollTop = 600;
    act(() => {
      fireEvent.scroll(scroller);
    });
    expect(scroller.style.getPropertyValue("--kb-chat-held")).toBe("0px");

    // Subsequent reply must be followed instead of leaving the reader stranded at the bottom.
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1100 });
    mockBoxMetrics(thread, { offsetHeight: 1100 });
    act(() => {
      triggerResize(thread);
    });
    expect(scroller.scrollTop).toBe(800);
  });

  test("separates reservation extent from natural thread height and preserves paused offset when viewport grows", () => {
    const items: Msg[] = [
      { id: "1", text: "First" },
      { id: "2", text: "Second" },
    ];
    const view = render(
      <Thread items={items} getKey={(m) => m.id} renderItem={(m) => <p>{m.text}</p>} />,
    );
    const scroller = view.getByRole("region", { name: "Conversation" });
    const extent = scroller.querySelector<HTMLElement>(".kb-chat-extent");
    const thread = scroller.querySelector<HTMLElement>(".kb-chat-thread") as HTMLElement;
    expect(extent).not.toBeNull();
    expect(extent?.contains(thread)).toBe(true);

    // Paused near bottom at scrollTop=500 with clientHeight=300 -> held=800px.
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 800 });
    mockBoxMetrics(thread, { offsetHeight: 800 });
    act(() => {
      triggerResize(thread);
    });
    scroller.scrollTop = 450;
    act(() => {
      fireEvent.wheel(scroller, { deltaY: -40 });
      fireEvent.scroll(scroller);
    });
    expect(scroller.style.getPropertyValue("--kb-chat-held")).toBe("750px");

    // Closing a half-height sheet grows viewport to 600 and browser clamps scrollTop to 200.
    mockBoxMetrics(scroller, { clientHeight: 600, scrollHeight: 800 });
    scroller.scrollTop = 200;
    act(() => {
      triggerResize(scroller);
    });
    expect(scroller.style.getPropertyValue("--kb-chat-held")).toBe("1050px");
    expect(scroller.scrollTop).toBe(450);
  });

  test("keeps Jump to latest visible when reservation extends past a collapsed natural thread", () => {
    const items: Msg[] = [
      { id: "1", text: "First" },
      { id: "2", text: "Second" },
    ];
    const view = render(
      <Thread items={items} getKey={(m) => m.id} renderItem={(m) => <p>{m.text}</p>} />,
    );
    const scroller = view.getByRole("region", { name: "Conversation" });
    const thread = scroller.querySelector<HTMLElement>(".kb-chat-thread") as HTMLElement;
    const turns = [...thread.children] as HTMLElement[];
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1000 });
    mockBoxMetrics(thread, { offsetHeight: 1000 });
    mockRect(scroller, 0, 300);
    mockRect(thread, 0, 1000);
    mockRect(turns[0] as HTMLElement, 0, 500);
    mockRect(turns[1] as HTMLElement, 500, 500);
    act(() => {
      triggerResize(thread);
    });

    // Pause at scrollTop=500 -> reserves 800px.
    scroller.scrollTop = 500;
    act(() => {
      fireEvent.wheel(scroller, { deltaY: -40 });
      fireEvent.scroll(scroller);
    });
    expect(scroller.style.getPropertyValue("--kb-chat-held")).toBe("800px");

    // Card below collapses to natural height 600, while reservation keeps scrollHeight at 800.
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 800 });
    mockBoxMetrics(thread, { offsetHeight: 600 });
    act(() => {
      triggerResize(thread);
    });

    const jumpWrap = view.container.querySelector<HTMLElement>(".kb-chat-jump");
    expect(jumpWrap?.getAttribute("data-shown")).toBe("true");
    const btn = view.getByRole("button", { name: "Jump to latest" });
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 600 });
    act(() => {
      fireEvent.click(btn);
    });
    expect(scroller.style.getPropertyValue("--kb-chat-held")).toBe("0px");
    expect(scroller.scrollTop).toBe(300);
    expect(jumpWrap?.getAttribute("data-shown")).toBe("false");
  });

  test("marks turns using host getRole, preserves roles across earlier-page prepends, and leaves omitted getRole unchanged", () => {
    interface Entry {
      readonly id: string;
      readonly text: string;
      readonly kind: ChatItemRole;
      readonly innerRole?: string;
    }

    const initial: Entry[] = [
      { id: "q2", text: "Second question", kind: "question" },
      { id: "a2", text: "Second answer", kind: "answer", innerRole: "question" },
      { id: "r2", text: "Review card", kind: "other", innerRole: "answer" },
    ];

    const view = render(
      <Thread
        items={initial}
        getKey={(m) => m.id}
        getRole={(m) => m.kind}
        renderItem={(m) =>
          m.innerRole ? (
            <article data-id={m.id} data-role={m.innerRole}>
              {m.text}
            </article>
          ) : (
            <p data-id={m.id}>{m.text}</p>
          )
        }
      />,
    );

    const readRoles = () =>
      [...view.container.querySelectorAll<HTMLElement>(".kb-chat-turn")].map((el) => [
        el.firstElementChild?.getAttribute("data-id"),
        el.getAttribute("data-role"),
      ]);

    // getRole wins over missing or conflicting element data-role.
    expect(readRoles()).toEqual([
      ["q2", "question"],
      ["a2", "answer"],
      ["r2", "other"],
    ]);

    // Prepending an earlier page above existing items keeps every item's role attached to its item.
    const prepended: Entry[] = [
      { id: "n1", text: "Session marker", kind: "other" },
      { id: "q1", text: "First question", kind: "question" },
      { id: "a1", text: "First answer", kind: "answer" },
      ...initial,
    ];
    view.rerender(
      <Thread
        items={prepended}
        getKey={(m) => m.id}
        getRole={(m) => m.kind}
        renderItem={(m) =>
          m.innerRole ? (
            <article data-id={m.id} data-role={m.innerRole}>
              {m.text}
            </article>
          ) : (
            <p data-id={m.id}>{m.text}</p>
          )
        }
      />,
    );
    expect(readRoles()).toEqual([
      ["n1", "other"],
      ["q1", "question"],
      ["a1", "answer"],
      ["q2", "question"],
      ["a2", "answer"],
      ["r2", "other"],
    ]);

    // Invalid runtime value returned from getRole normalizes safely to "other".
    view.rerender(
      <Thread
        items={[{ id: "bad", text: "Untyped host value", kind: "other" }]}
        getKey={(m) => m.id}
        getRole={() => "unknown" as unknown as ChatItemRole}
        renderItem={(m) => <p data-id={m.id}>{m.text}</p>}
      />,
    );
    expect(readRoles()).toEqual([["bad", "other"]]);

    // Omitting getRole keeps plain items at data-role="other" just as before.
    view.rerender(
      <Thread
        items={initial}
        getKey={(m) => m.id}
        renderItem={(m) => <p data-id={m.id}>{m.text}</p>}
      />,
    );
    expect(readRoles()).toEqual([
      ["q2", "other"],
      ["a2", "other"],
      ["r2", "other"],
    ]);
  });

  test("pins long aria-busy answer to preceding question marked via getRole", () => {
    const items: { id: string; text: string; role: ChatItemRole; busy?: boolean }[] = [
      { id: "q1", text: "Short question", role: "question" },
      { id: "a1", text: "Long streaming answer", role: "answer", busy: true },
    ];
    const view = render(
      <Thread
        items={items}
        getKey={(m) => m.id}
        getRole={(m) => m.role}
        renderItem={(m) => <article aria-busy={m.busy}>{m.text}</article>}
      />,
    );
    const scroller = view.getByRole("region", { name: "Conversation" });
    const threadEl = scroller.querySelector<HTMLElement>(".kb-chat-thread") as HTMLElement;
    const turns = [...threadEl.children] as HTMLElement[];
    mockBoxMetrics(scroller, { clientHeight: 300, scrollHeight: 1160 });
    mockBoxMetrics(threadEl, { offsetHeight: 1160 });
    mockRect(scroller, 0, 300);
    mockRect(threadEl, 0, 1160);
    mockRect(turns[0] as HTMLElement, 200, 60);
    mockRect(turns[1] as HTMLElement, 260, 900);
    scroller.scrollTop = 0;

    act(() => {
      triggerResize(threadEl);
    });
    expect(scroller.scrollTop).toBe(200);
  });

  test("applies .kb-chat-prose only to items whose resolved role is answer", () => {
    const items: { id: string; text: string; role: ChatItemRole }[] = [
      { id: "q1", text: "Question text", role: "question" },
      { id: "a1", text: "Answer text", role: "answer" },
      { id: "r1", text: "Review card", role: "other" },
    ];

    const view = render(
      <Thread
        items={items}
        getKey={(m) => m.id}
        getRole={(m) => m.role}
        renderItem={(m) => <article data-id={m.id}>{m.text}</article>}
      />,
    );

    const turns = [...view.container.querySelectorAll<HTMLElement>(".kb-chat-turn")];
    expect(
      turns.map((el) => [
        el.getAttribute("data-role"),
        el.classList.contains("kb-chat-prose"),
        el.firstElementChild?.getAttribute("data-id"),
      ]),
    ).toEqual([
      ["question", false, "q1"],
      ["answer", true, "a1"],
      ["other", false, "r1"],
    ]);

    // Also applies when role is resolved from element data-role without getRole.
    view.rerender(
      <Thread
        items={items}
        getKey={(m) => m.id}
        renderItem={(m) => (
          <article data-id={m.id} data-role={m.role}>
            {m.text}
          </article>
        )}
      />,
    );

    const fallbackTurns = [...view.container.querySelectorAll<HTMLElement>(".kb-chat-turn")];
    expect(
      fallbackTurns.map((el) => [
        el.getAttribute("data-role"),
        el.classList.contains("kb-chat-prose"),
      ]),
    ).toEqual([
      ["question", false],
      ["answer", true],
      ["other", false],
    ]);
  });

  test("makes plain answer <pre> blocks keyboard focusable without touching non-answers, explicit tabindex, or component-owned frames", () => {
    const items: { id: string; role: ChatItemRole }[] = [
      { id: "q1", role: "question" },
      { id: "a1", role: "answer" },
    ];

    const renderItem = (m: { id: string; role: ChatItemRole }) =>
      m.role === "question" ? (
        <pre data-testid="q-pre">
          <code>question code</code>
        </pre>
      ) : (
        <article>
          <pre data-testid={`${m.id}-plain-pre`}>
            <code>plain answer code</code>
          </pre>
          <pre data-testid={`${m.id}-explicit-pre`} tabIndex={-1}>
            <code>explicit tabindex</code>
          </pre>
          <div data-kb-surface="recessed" data-block="">
            <pre data-testid={`${m.id}-component-pre`}>
              <code>component frame</code>
            </pre>
          </div>
        </article>
      );

    const view = render(
      <Thread items={items} getKey={(m) => m.id} getRole={(m) => m.role} renderItem={renderItem} />,
    );

    expect(view.getByTestId("a1-plain-pre").getAttribute("tabindex")).toBe("0");
    expect(view.getByTestId("q-pre").getAttribute("tabindex")).toBeNull();
    expect(view.getByTestId("a1-explicit-pre").getAttribute("tabindex")).toBe("-1");
    expect(view.getByTestId("a1-component-pre").getAttribute("tabindex")).toBeNull();

    // Newly appended answer turn also gets tabindex="0" on its plain <pre>.
    view.rerender(
      <Thread
        items={[...items, { id: "a2", role: "answer" }]}
        getKey={(m) => m.id}
        getRole={(m) => m.role}
        renderItem={renderItem}
      />,
    );
    expect(view.getByTestId("a2-plain-pre").getAttribute("tabindex")).toBe("0");
  });

  test("AC-002: marks only live-appended turns with data-arriving and never initial, restored history, or earlier pages", () => {
    const turnAttr = (container: HTMLElement) =>
      [...container.querySelectorAll<HTMLElement>(".kb-chat-turn[data-role]")].map((el) => [
        el.textContent,
        el.getAttribute("data-arriving"),
      ]);

    // 1. Restored history after historyStatus="loading" must not animate.
    const view = render(
      <Thread
        items={[]}
        historyStatus="loading"
        getKey={(m: { id: string; text: string }) => m.id}
        getRole={() => "answer"}
        renderItem={(m) => <p>{m.text}</p>}
      />,
    );
    const history = [
      { id: "h1", text: "History 1" },
      { id: "h2", text: "History 2" },
    ];
    view.rerender(
      <Thread
        items={history}
        historyStatus="idle"
        getKey={(m) => m.id}
        getRole={() => "answer"}
        renderItem={(m) => <p>{m.text}</p>}
      />,
    );
    expect(turnAttr(view.container)).toEqual([
      ["History 1", null],
      ["History 2", null],
    ]);

    // 2. Prepended earlier page must not animate.
    const withEarlier = [{ id: "e0", text: "Earlier 0" }, ...history];
    view.rerender(
      <Thread
        items={withEarlier}
        historyStatus="idle"
        getKey={(m) => m.id}
        getRole={() => "answer"}
        renderItem={(m) => <p>{m.text}</p>}
      />,
    );
    expect(turnAttr(view.container)).toEqual([
      ["Earlier 0", null],
      ["History 1", null],
      ["History 2", null],
    ]);

    // 3. Live-appended turn gets data-arriving="true" and retains it across subsequent updates.
    const withLive = [...withEarlier, { id: "live-1", text: "Live 1" }];
    view.rerender(
      <Thread
        items={withLive}
        historyStatus="idle"
        getKey={(m) => m.id}
        getRole={() => "answer"}
        renderItem={(m) => <p>{m.text}</p>}
      />,
    );
    expect(turnAttr(view.container)).toEqual([
      ["Earlier 0", null],
      ["History 1", null],
      ["History 2", null],
      ["Live 1", "true"],
    ]);

    // Updating the live turn in place keeps data-arriving="true" without cancelling mid-flight.
    view.rerender(
      <Thread
        items={[...withEarlier, { id: "live-1", text: "Live 1 updated" }]}
        historyStatus="idle"
        getKey={(m) => m.id}
        getRole={() => "answer"}
        renderItem={(m) => <p>{m.text}</p>}
      />,
    );
    expect(turnAttr(view.container)).toEqual([
      ["Earlier 0", null],
      ["History 1", null],
      ["History 2", null],
      ["Live 1 updated", "true"],
    ]);
  });
});
