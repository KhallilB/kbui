import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { useState } from "react";
import { Chat } from "./Chat";
import { ReturnHeader } from "./ReturnHeader";
import { type ChatDetail, Root, useChatContext } from "./Root";
import { Thread } from "./Thread";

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

describe("Chat and Root", () => {
  test("composes Root + Thread + slots, exposes compound parts, and rejects mixed ownership (AC-001)", () => {
    expect(Chat.Root).toBe(Root);
    expect(Chat.Thread).toBe(Thread);
    expect(Chat.ReturnHeader).toBe(ReturnHeader);

    const items = [{ id: "1", text: "Hello from host" }];
    const view = render(
      <Chat
        items={items}
        getKey={(m) => m.id}
        renderItem={(m) => <p>{m.text}</p>}
        header={<div data-testid="header">Workspace Header</div>}
        footer={<textarea aria-label="Message" defaultValue="Draft" />}
      />,
    );

    const root = view.getByRole("region", { name: "KB Chat" });
    expect(root.className).toContain("kb-chat");
    expect(root.getAttribute("data-pane")).toBe("closed");
    expect(root.getAttribute("data-touch")).toBe("false");
    expect(root.getAttribute("data-sheet")).toBe("false");
    expect(view.getByText("Workspace Header")).not.toBeNull();
    expect(view.getByText("Hello from host")).not.toBeNull();
    expect(view.getByRole("textbox", { name: "Message" })).not.toBeNull();

    const consoleError = console.error;
    console.error = () => {};
    try {
      expect(() =>
        render(
          <Chat
            items={items}
            getKey={(m) => m.id}
            renderItem={(m) => <p>{m.text}</p>}
            {...({ endpoint: "/api/chat" } as Record<string, unknown>)}
          />,
        ),
      ).toThrow(/single-writer/i);
    } finally {
      console.error = consoleError;
    }
  });

  test("adapts wide/narrow/touch layouts, preserves drafts on narrow stacked detail, and restores focus (AC-002)", () => {
    function Harness({ touch = false, sheet = false }: { touch?: boolean; sheet?: boolean }) {
      const [detail, setDetail] = useState<ChatDetail | null>(null);
      return (
        <Chat
          touch={touch}
          items={[{ id: "1", text: "Review item" }]}
          getKey={(m) => m.id}
          renderItem={(m) => (
            <div>
              <p>{m.text}</p>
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
            </div>
          )}
          detail={detail}
          onCloseDetail={() => setDetail(null)}
          footer={<textarea aria-label="Message" />}
        />
      );
    }

    const view = render(<Harness />);
    const root = view.getByRole("region", { name: "KB Chat" });
    const main = root.querySelector<HTMLElement>(".kb-chat-main");
    const composer = view.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    const inspectBtn = view.getByRole("button", { name: "Inspect check" });
    expect(main).not.toBeNull();

    // Type an unsent draft in the composer before opening detail.
    fireEvent.change(composer, { target: { value: "Keep this unsent draft" } });
    expect(composer.value).toBe("Keep this unsent draft");

    // Wide layout (>= 760px): detail opens beside thread with Close {title} icon button.
    act(() => {
      setContainerWidth(root, 800);
    });
    expect(root.getAttribute("data-layout")).toBe("wide");

    inspectBtn.focus();
    fireEvent.click(inspectBtn);

    expect(root.getAttribute("data-pane")).toBe("open");
    expect(main?.hasAttribute("inert")).toBe(false);
    const pane = root.querySelector<HTMLElement>("aside.kb-chat-pane");
    expect(pane).not.toBeNull();
    expect(view.getByRole("button", { name: "Close Compare" })).not.toBeNull();
    expect(view.queryByRole("button", { name: "Back to review" })).toBeNull();

    // Pressing Escape while focus is in the composer closes the pane without stealing focus.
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
    expect(backBtn).not.toBeNull();
    expect(document.activeElement).toBe(backBtn);
    expect(composer.isConnected).toBe(true);
    expect(composer.value).toBe("Keep this unsent draft");

    // Closing via Back restores focus to trigger and sets data-returned highlight.
    fireEvent.click(backBtn);
    expect(root.getAttribute("data-pane")).toBe("closed");
    expect(main?.hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(inspectBtn);
    expect(inspectBtn.hasAttribute("data-returned")).toBe(true);
    expect(composer.value).toBe("Keep this unsent draft");

    // Re-open in narrow and close with Escape from inside pane -> also restores focus.
    fireEvent.click(inspectBtn);
    const paneAgain = root.querySelector<HTMLElement>("aside.kb-chat-pane");
    expect(paneAgain).not.toBeNull();
    if (paneAgain) {
      fireEvent.keyDown(paneAgain, { key: "Escape" });
    }
    expect(root.getAttribute("data-pane")).toBe("closed");
    expect(document.activeElement).toBe(inspectBtn);

    // Touch always forces narrow layout even at >= 760px.
    view.rerender(<Harness touch />);
    act(() => {
      setContainerWidth(root, 960);
    });
    expect(root.getAttribute("data-touch")).toBe("true");
    expect(root.getAttribute("data-layout")).toBe("narrow");

    // Half-height sheet in narrow layout leaves .kb-chat-main non-inert and sets data-sheet="true".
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
        <Thread
          items={[]}
          historyStatus="loading"
          getKey={(m: { id: string }) => m.id}
          renderItem={() => null}
        />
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

    // Track DOM text mutations to prove duplicate emissions are deduplicated.
    const updates: string[] = [];
    const mo = new MutationObserver(() => {
      updates.push(liveRegion.textContent ?? "");
    });
    mo.observe(liveRegion, { childList: true, characterData: true, subtree: true });

    // Re-rendering with the exact same announcement does not re-emit or move focus.
    view.rerender(
      <Root announcement="Checks passed on commit r4.">
        <ContextProbe />
        <Thread
          items={[]}
          historyStatus="idle"
          getKey={(m: { id: string }) => m.id}
          renderItem={() => null}
        />
      </Root>,
    );
    expect(updates).toEqual([]);
    expect(document.activeElement).toBe(focusBtn);

    // New host wording updates live region once without moving focus.
    view.rerender(
      <Root announcement="Recheck failed on commit r5.">
        <ContextProbe />
        <Thread
          items={[]}
          historyStatus="idle"
          getKey={(m: { id: string }) => m.id}
          renderItem={() => null}
        />
      </Root>,
    );
    expect(liveRegion.textContent).toBe("Recheck failed on commit r5.");
    expect(document.activeElement).toBe(focusBtn);

    // Context announce() deduplicates duplicate messages and never steals focus.
    act(() => {
      announcerRef.current?.("Earlier messages loaded.");
    });
    expect(liveRegion.textContent).toBe("Earlier messages loaded.");
    const countAfterFirst = updates.length;
    act(() => {
      announcerRef.current?.("Earlier messages loaded.");
    });
    expect(updates.length).toBe(countAfterFirst);
    expect(document.activeElement).toBe(focusBtn);

    mo.disconnect();
  });

  test("forwards getRole from Chat to Thread turn wrappers", () => {
    const items = [
      { id: "1", kind: "question" as const, text: "What changed?" },
      { id: "2", kind: "answer" as const, text: "Only one file." },
      { id: "3", kind: "other" as const, text: "Review card" },
    ];
    const view = render(
      <Chat
        items={items}
        getKey={(m) => m.id}
        getRole={(m) => m.kind}
        renderItem={(m) => <p>{m.text}</p>}
      />,
    );
    const roles = [...view.container.querySelectorAll<HTMLElement>(".kb-chat-turn")].map((el) =>
      el.getAttribute("data-role"),
    );
    expect(roles).toEqual(["question", "answer", "other"]);
  });

  test("restores focus to pointer-activated trigger even when browser click does not focus buttons", () => {
    function Harness() {
      const [detail, setDetail] = useState<ChatDetail | null>(null);
      return (
        <Chat
          items={[{ id: "1", text: "Summary" }]}
          getKey={(m) => m.id}
          renderItem={(m) => (
            <button
              type="button"
              onClick={() => setDetail({ title: "Evidence", content: <p>{m.text}</p> })}
            >
              Open evidence
            </button>
          )}
          detail={detail}
          onCloseDetail={() => setDetail(null)}
        />
      );
    }

    const view = render(<Harness />);
    const root = view.getByRole("region", { name: "KB Chat" });
    act(() => {
      setContainerWidth(root, 1200);
    });
    const trigger = view.getByRole("button", { name: "Open evidence" });

    // Simulate WebKit mouse click: pointerdown + click without moving document.activeElement.
    fireEvent.pointerDown(trigger);
    expect(document.activeElement).toBe(document.body);
    fireEvent.click(trigger);

    const pane = root.querySelector<HTMLElement>("aside.kb-chat-pane");
    expect(pane).not.toBeNull();
    if (pane) fireEvent.keyDown(pane, { key: "Escape" });

    expect(root.getAttribute("data-pane")).toBe("closed");
    expect(document.activeElement).toBe(trigger);
  });

  test("AC-003: in wide panes Back shows only when there is a view to go back to; otherwise Close does", () => {
    function InnerList({ onInspect }: { readonly onInspect: () => void }) {
      const [openRow, setOpenRow] = useState(false);
      return (
        <div>
          <button type="button" aria-expanded={openRow} onClick={() => setOpenRow((v) => !v)}>
            Row 1
          </button>
          {openRow && (
            <div>
              <button type="button" onClick={onInspect}>
                Inspect build
              </button>
            </div>
          )}
        </div>
      );
    }

    function Harness() {
      const [stack, setStack] = useState<readonly ChatDetail[]>([]);
      const openFirst = () =>
        setStack((prev) =>
          prev.length > 0
            ? []
            : [
                {
                  key: "inbox",
                  title: "Waiting on you",
                  backTo: "chat",
                  content: (
                    <InnerList
                      onInspect={() =>
                        setStack((cur) => [
                          ...cur,
                          {
                            key: "build",
                            title: "Build",
                            backTo: "waiting on you",
                            content: <p>Build log output</p>,
                          },
                        ])
                      }
                    />
                  ),
                },
              ],
        );

      return (
        <Chat
          items={[{ id: "1", text: "Review ready" }]}
          getKey={(m) => m.id}
          renderItem={(m) => (
            <button type="button" aria-expanded={stack.length > 0} onClick={openFirst}>
              {m.text}
            </button>
          )}
          detail={stack}
          onCloseDetail={() => setStack((prev) => prev.slice(0, -1))}
          footer={<textarea aria-label="Message" />}
        />
      );
    }

    const view = render(<Harness />);
    const root = view.getByRole("region", { name: "KB Chat" });
    act(() => {
      setContainerWidth(root, 960);
    });
    expect(root.getAttribute("data-layout")).toBe("wide");

    const composer = view.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    fireEvent.change(composer, { target: { value: "Unsent draft" } });

    const openBtn = view.getByRole("button", { name: "Review ready" });
    openBtn.focus();
    fireEvent.click(openBtn);

    // Level 1 in wide: Close shows, Back does not.
    expect(view.getByRole("button", { name: "Close Waiting on you" })).not.toBeNull();
    expect(view.queryByRole("button", { name: /Back to/i })).toBeNull();

    // Open row inside level 1, record scrollTop, and step into level 2.
    const body0 = root.querySelector<HTMLElement>(".kb-chat-pane-body");
    expect(body0).not.toBeNull();
    if (body0) body0.scrollTop = 180;

    const rowBtn = view.getByRole("button", { name: "Row 1" });
    fireEvent.click(rowBtn);
    expect(rowBtn.getAttribute("aria-expanded")).toBe("true");

    const inspectBtn = view.getByRole("button", { name: "Inspect build" });
    inspectBtn.focus();
    fireEvent.click(inspectBtn);

    // Level 2 in wide: Back to waiting on you shows, Close does not.
    const backNested = view.getByRole("button", { name: "Back to waiting on you" });
    expect(backNested).not.toBeNull();
    expect(document.activeElement).toBe(backNested);
    expect(view.queryByRole("button", { name: /Close /i })).toBeNull();

    // Pressing Back returns to level 1, restores Close, keeps open row + scrollTop, and focuses Inspect build.
    fireEvent.click(backNested);
    expect(view.getByRole("button", { name: "Close Waiting on you" })).not.toBeNull();
    expect(view.queryByRole("button", { name: /Back to/i })).toBeNull();
    expect(view.getByRole("button", { name: "Row 1" }).getAttribute("aria-expanded")).toBe("true");
    expect(body0?.scrollTop).toBe(180);
    expect(document.activeElement).toBe(inspectBtn);
    expect(inspectBtn.hasAttribute("data-returned")).toBe(true);

    // Pressing Escape at level 1 closes pane, returns focus to chat trigger, and preserves draft.
    const pane = root.querySelector<HTMLElement>("aside.kb-chat-pane");
    expect(pane).not.toBeNull();
    if (pane) fireEvent.keyDown(pane, { key: "Escape" });
    expect(root.getAttribute("data-pane")).toBe("closed");
    expect(document.activeElement).toBe(openBtn);
    expect(composer.value).toBe("Unsent draft");
  });

  test("in touch mode, pointer-tapping a nested trigger returns focus to that button even when header Back kept focus", () => {
    function Harness() {
      const [stack, setStack] = useState<readonly ChatDetail[]>([]);
      return (
        <Chat
          touch
          items={[{ id: "1", text: "Waiting on you" }]}
          getKey={(m) => m.id}
          renderItem={(m) => (
            <button
              type="button"
              onClick={() =>
                setStack([
                  {
                    key: "inbox",
                    title: "Waiting on you",
                    backTo: "chat",
                    content: (
                      <button
                        type="button"
                        onClick={() =>
                          setStack((cur) => [
                            ...cur,
                            {
                              key: "build",
                              title: "Build",
                              backTo: "waiting on you",
                              content: <p>Log</p>,
                            },
                          ])
                        }
                      >
                        Inspect build
                      </button>
                    ),
                  },
                ])
              }
            >
              {m.text}
            </button>
          )}
          detail={stack}
          onCloseDetail={() => setStack((cur) => cur.slice(0, -1))}
          footer={<textarea aria-label="Message" />}
        />
      );
    }

    const view = render(<Harness />);
    const composer = view.getByRole("textbox", { name: "Message" });
    const openBtn = view.getByRole("button", { name: "Waiting on you" });

    // Composer holds focus while user taps Waiting on you (touch prevents mousedown focus shift).
    composer.focus();
    fireEvent.pointerDown(openBtn);
    fireEvent.click(openBtn);

    const backToChat = view.getByRole("button", { name: "Back to chat" });
    expect(document.activeElement).toBe(backToChat);

    // Back to chat holds focus while user taps Inspect build inside pane body.
    const inspectBtn = view.getByRole("button", { name: "Inspect build" });
    fireEvent.pointerDown(inspectBtn);
    fireEvent.click(inspectBtn);

    const backNested = view.getByRole("button", { name: "Back to waiting on you" });
    expect(document.activeElement).toBe(backNested);

    // Back returns to Inspect build, then Back to chat returns to Waiting on you (not composer).
    fireEvent.click(backNested);
    expect(document.activeElement).toBe(inspectBtn);

    fireEvent.click(view.getByRole("button", { name: "Back to chat" }));
    expect(document.activeElement).toBe(openBtn);
  });

  test("single-object nested detail shows Back in wide panes and restores scrollTop and data-origin focus", () => {
    function Harness() {
      const [step, setStep] = useState<0 | 1 | 2>(0);
      const detail: ChatDetail | null =
        step === 0
          ? null
          : step === 1
            ? {
                key: "inbox",
                title: "Waiting on you",
                backTo: "chat",
                content: (
                  <button type="button" data-origin="row-check" onClick={() => setStep(2)}>
                    Inspect check
                  </button>
                ),
              }
            : {
                key: "check",
                title: "Build",
                nested: true,
                backTo: "waiting on you",
                returnFocusTo: "row-check",
                content: <p>Build log</p>,
              };
      return (
        <Chat
          items={[{ id: "1", text: "Open inbox" }]}
          getKey={(m) => m.id}
          renderItem={(m) => (
            <button type="button" onClick={() => setStep((s) => (s > 0 ? 0 : 1))}>
              {m.text}
            </button>
          )}
          detail={detail}
          onCloseDetail={() => setStep((s) => (s === 2 ? 1 : 0))}
        />
      );
    }

    const view = render(<Harness />);
    const root = view.getByRole("region", { name: "KB Chat" });
    act(() => {
      setContainerWidth(root, 960);
    });

    fireEvent.click(view.getByRole("button", { name: "Open inbox" }));
    expect(view.getByRole("button", { name: "Close Waiting on you" })).not.toBeNull();
    const body = root.querySelector<HTMLElement>(".kb-chat-pane-body");
    if (body) body.scrollTop = 140;

    fireEvent.click(view.getByRole("button", { name: "Inspect check" }));
    const backBtn = view.getByRole("button", { name: "Back to waiting on you" });
    expect(backBtn).not.toBeNull();
    expect(view.queryByRole("button", { name: /Close /i })).toBeNull();

    fireEvent.click(backBtn);
    expect(view.getByRole("button", { name: "Close Waiting on you" })).not.toBeNull();
    expect(root.querySelector<HTMLElement>(".kb-chat-pane-body")?.scrollTop).toBe(140);
    expect(document.activeElement).toBe(view.getByRole("button", { name: "Inspect check" }));
  });

  test("opening directly into nested detail or pre-populated stack still returns focus to the main trigger on close", () => {
    function Harness() {
      const [detail, setDetail] = useState<ChatDetail | readonly ChatDetail[] | null>(null);
      return (
        <Chat
          items={[{ id: "1", text: "Direct nested" }]}
          getKey={(m) => m.id}
          renderItem={() => (
            <div>
              <button
                type="button"
                onClick={() =>
                  setDetail({
                    key: "direct",
                    title: "Build",
                    nested: true,
                    backTo: "review",
                    content: <p>Direct nested log</p>,
                  })
                }
              >
                Open direct nested
              </button>
              <button
                type="button"
                onClick={() =>
                  setDetail([
                    { key: "l1", title: "Waiting on you", content: <p>Inbox</p> },
                    { key: "l2", title: "Build", backTo: "waiting on you", content: <p>Log</p> },
                  ])
                }
              >
                Open pre-populated stack
              </button>
            </div>
          )}
          detail={detail}
          onCloseDetail={() => setDetail(null)}
          footer={<textarea aria-label="Message" />}
        />
      );
    }

    const view = render(<Harness />);
    const root = view.getByRole("region", { name: "KB Chat" });
    act(() => {
      setContainerWidth(root, 960);
    });

    const directBtn = view.getByRole("button", { name: "Open direct nested" });
    directBtn.focus();
    fireEvent.click(directBtn);
    fireEvent.click(view.getByRole("button", { name: "Back to review" }));
    expect(document.activeElement).toBe(directBtn);

    const stackBtn = view.getByRole("button", { name: "Open pre-populated stack" });
    stackBtn.focus();
    fireEvent.click(stackBtn);
    fireEvent.click(view.getByRole("button", { name: "Back to waiting on you" }));
    expect(document.activeElement).toBe(stackBtn);
  });

  test("resolves nested returnFocusTo within the restored active body rather than hidden earlier levels", () => {
    function Harness() {
      const [depth, setDepth] = useState<0 | 1 | 2 | 3>(0);
      const levels: readonly ChatDetail[] = [
        {
          key: "l1",
          title: "Level 1",
          content: (
            <button type="button" data-origin="shared-row" onClick={() => setDepth(2)}>
              Level 1 row
            </button>
          ),
        },
        {
          key: "l2",
          title: "Level 2",
          backTo: "level 1",
          content: (
            <button type="button" data-origin="shared-row" onClick={() => setDepth(3)}>
              Level 2 row
            </button>
          ),
        },
        {
          key: "l3",
          title: "Level 3",
          backTo: "level 2",
          returnFocusTo: "shared-row",
          content: <p>Leaf view</p>,
        },
      ];
      return (
        <Chat
          items={[{ id: "1", text: "Open" }]}
          getKey={(m) => m.id}
          renderItem={(m) => (
            <button type="button" onClick={() => setDepth(1)}>
              {m.text}
            </button>
          )}
          detail={levels.slice(0, depth)}
          onCloseDetail={() => setDepth((d) => (d > 0 ? ((d - 1) as 0 | 1 | 2) : 0))}
        />
      );
    }

    const view = render(<Harness />);
    const root = view.getByRole("region", { name: "KB Chat" });
    act(() => {
      setContainerWidth(root, 960);
    });

    fireEvent.click(view.getByRole("button", { name: "Open" }));
    fireEvent.click(view.getByRole("button", { name: "Level 1 row" }));
    const l2Btn = view.getByRole("button", { name: "Level 2 row" });
    fireEvent.click(l2Btn);

    fireEvent.click(view.getByRole("button", { name: "Back to level 2" }));
    expect(document.activeElement).toBe(l2Btn);
  });
});
