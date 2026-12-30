import { afterEach, describe, expect, test } from "bun:test";
import { createDraftController, type NavTarget } from "@kb.ui/chat-core";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { Composer, type ComposerSendPayload } from "./Composer";
import { Root } from "./Root";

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
for (const proto of [
  globalThis.HTMLElement?.prototype,
  Object.getPrototypeOf(document.createElement("textarea")),
]) {
  if (!proto) continue;
  if (!("attachEvent" in proto))
    Object.defineProperty(proto, "attachEvent", { value: () => {}, configurable: true });
  if (!("detachEvent" in proto))
    Object.defineProperty(proto, "detachEvent", { value: () => {}, configurable: true });
}
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  cleanup();
});

const targetA: NavTarget = { kind: "file", ref: "src/a.ts", label: "a.ts" };
const targetB: NavTarget = { kind: "file", ref: "src/b.ts", label: "b.ts" };

describe("Composer", () => {
  test("delegates draft state to createDraftController and preserves draft on send error/conflict", async () => {
    const controller = createDraftController({ selection: targetA });
    const sent: ComposerSendPayload[] = [];
    let shouldFail: "none" | "fail" | "conflict" = "fail";

    const view = render(
      <Root>
        <Composer
          controller={controller}
          onSend={async (payload) => {
            sent.push(payload);
            if (shouldFail === "fail") throw new Error("Network down");
            if (shouldFail === "conflict") {
              controller.conflictSend("Revision moved");
              return;
            }
          }}
        />
      </Root>,
    );

    const field = view.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    const sendBtn = view.getByRole("button", { name: "Send" }) as HTMLButtonElement;
    expect(sendBtn.getAttribute("aria-disabled")).toBe("true");

    fireEvent.input(field, { target: { value: "Review migration" } });
    expect(controller.getSnapshot().text).toBe("Review migration");
    expect(sendBtn.getAttribute("aria-disabled")).toBe("false");

    // Mid-draft host selection change sets selectionPrompt and blocks Send until resolved.
    act(() => {
      controller.setHostSelection(targetB);
    });
    expect(controller.getSnapshot().selectionPrompt).not.toBeNull();
    expect(sendBtn.getAttribute("aria-disabled")).toBe("true");

    act(() => {
      controller.keepSelection();
    });
    expect(controller.getSnapshot().selection).toEqual(targetA);
    expect(sendBtn.getAttribute("aria-disabled")).toBe("false");

    // Failed send preserves draft and announces failure.
    await act(async () => {
      fireEvent.click(sendBtn);
    });
    expect(sent.length).toBe(1);
    expect(sent[0]?.selection).toEqual(targetA);
    expect(controller.getSnapshot().sendStatus).toBe("failed");
    expect(field.value).toBe("Review migration");
    expect(view.container.querySelector('[role="status"]')?.textContent).toBe(
      "Your message didn’t send. It’s still here.",
    );

    // Conflict preserves draft and shows "Your draft is still here." hint.
    shouldFail = "conflict";
    await act(async () => {
      fireEvent.click(sendBtn);
    });
    expect(controller.getSnapshot().sendStatus).toBe("conflict");
    expect(field.value).toBe("Review migration");
    expect(view.container.querySelector(".kb-chat-hint")?.textContent).toBe(
      "Your draft is still here.",
    );

    // Successful send clears draft.
    shouldFail = "none";
    await act(async () => {
      fireEvent.click(sendBtn);
    });
    expect(controller.getSnapshot().sendStatus).toBe("idle");
    expect(field.value).toBe("");
  });

  test("enforces IME-safe Enter, Shift+Enter newline, expand/shrink data-tall, Cmd/Ctrl+Enter, Escape, and plain @ /", () => {
    const sent: string[] = [];
    const view = render(
      <Composer
        onSend={(p) => {
          sent.push(p.text);
        }}
      />,
    );
    const field = view.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    const dock = view.container.querySelector<HTMLElement>(".kb-chat-dock");
    const well = view.container.querySelector<HTMLElement>(".kb-chat-composer");

    field.focus();
    fireEvent.input(field, { target: { value: "/review @alice" } });
    expect(field.value).toBe("/review @alice");
    expect(view.queryByRole("listbox")).toBeNull();

    // IME composing Enter (isComposing or keyCode 229) must never submit.
    fireEvent.keyDown(field, { key: "Enter", isComposing: true });
    fireEvent.keyDown(field, { key: "Enter", keyCode: 229 });
    expect(sent).toEqual([]);

    // Shift+Enter never submits.
    fireEvent.keyDown(field, { key: "Enter", shiftKey: true });
    expect(sent).toEqual([]);

    // Plain Enter submits when collapsed.
    fireEvent.keyDown(field, { key: "Enter" });
    expect(sent).toEqual(["/review @alice"]);

    // Overflowing multiline draft reveals Expand button.
    Object.defineProperty(field, "scrollHeight", { value: 220, configurable: true });
    Object.defineProperty(field, "clientHeight", { value: 120, configurable: true });
    fireEvent.input(field, { target: { value: "Line 1\nLine 2\nLine 3\nLine 4" } });

    fireEvent.click(view.getByRole("button", { name: "Expand message" }));
    expect(dock?.getAttribute("data-tall")).toBe("true");
    expect(well?.getAttribute("data-tall")).toBe("true");
    expect(Boolean(view.getByRole("button", { name: "Shrink message" }))).toBe(true);

    // Plain Enter in expanded field does NOT submit.
    field.focus();
    fireEvent.keyDown(field, { key: "Enter" });
    expect(sent).toEqual(["/review @alice"]);

    // Escape shrinks expanded field while preserving words, cursor, and focus.
    field.setSelectionRange(6, 6);
    fireEvent.keyDown(field, { key: "Escape" });
    expect(dock?.getAttribute("data-tall")).toBe("false");
    expect(field.value).toBe("Line 1\nLine 2\nLine 3\nLine 4");
    expect(field.selectionStart).toBe(6);
    expect(document.activeElement).toBe(field);

    // Cmd/Ctrl+Enter submits at any size.
    fireEvent.click(view.getByRole("button", { name: "Expand message" }));
    expect(dock?.getAttribute("data-tall")).toBe("true");
    field.focus();
    fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
    expect(sent).toEqual(["/review @alice", "Line 1\nLine 2\nLine 3\nLine 4"]);
  });

  test("gates Stop and Queue visibility on callbacks, shows Stopping while pending, and renders offline strip", () => {
    const queued: string[] = [];
    let stops = 0;

    const view = render(
      <Root>
        <Composer running onSend={() => {}} />
      </Root>,
    );
    expect(view.queryByRole("button", { name: "Stop" })).toBeNull();
    expect(view.queryByRole("button", { name: "Queue" })).toBeNull();
    expect(view.queryByRole("button", { name: "Send" })).toBeNull();

    view.rerender(
      <Root>
        <Composer
          running
          onStop={() => {
            stops += 1;
          }}
          onQueue={(p) => {
            queued.push(p.text);
          }}
          onSend={() => {}}
        />
      </Root>,
    );
    const stopBtn = view.getByRole("button", { name: "Stop" });
    expect(view.queryByRole("button", { name: "Queue" })).toBeNull();
    fireEvent.click(stopBtn);
    expect(stops).toBe(1);
    expect(view.container.querySelector('[role="status"]')?.textContent).toBe("Stopping.");

    const field = view.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    fireEvent.input(field, { target: { value: "Follow-up" } });
    const queueBtn = view.getByRole("button", { name: "Queue" });
    expect(view.container.querySelector(".kb-chat-hint")?.textContent).toBe(
      "Sends when this finishes.",
    );
    fireEvent.click(queueBtn);
    expect(queued).toEqual(["Follow-up"]);
    expect(view.container.querySelector('[role="status"]')?.textContent).toBe(
      "Queued. It sends when this finishes.",
    );

    view.rerender(
      <Root>
        <Composer running stopping onStop={() => {}} onSend={() => {}} />
      </Root>,
    );
    expect(view.getByRole("button", { name: "Stopping" }).getAttribute("aria-disabled")).toBe(
      "true",
    );

    view.rerender(
      <Root>
        <Composer offline onSend={() => {}} />
      </Root>,
    );
    expect(view.getByText("You’re offline.")).not.toBeNull();
    expect(view.queryByRole("button", { name: "Queue" })).toBeNull();
  });

  test("preserves newer controlled text when an asynchronous send completes", async () => {
    let finishFirst!: () => void;
    let finishSecond!: () => void;
    let sends = 0;
    let value = "First draft";
    const changes: string[] = [];

    const renderControlled = (view?: ReturnType<typeof render>) => {
      const ui = (
        <Composer
          value={value}
          onValueChange={(next) => {
            changes.push(next);
            value = next;
          }}
          onSend={() => {
            sends += 1;
            return new Promise<void>((resolve) => {
              if (sends === 1) finishFirst = resolve;
              else finishSecond = resolve;
            });
          }}
        />
      );
      if (view) {
        view.rerender(ui);
        return view;
      }
      return render(ui);
    };

    const view = renderControlled();
    const field = view.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;

    // Submit "First draft", then edit to "Second draft" while the first send is still in flight.
    fireEvent.click(view.getByRole("button", { name: "Send" }));
    fireEvent.input(field, { target: { value: "Second draft" } });
    renderControlled(view);
    expect(field.value).toBe("Second draft");

    await act(async () => {
      finishFirst();
    });
    renderControlled(view);
    expect(value).toBe("Second draft");
    expect(field.value).toBe("Second draft");
    expect(changes).toEqual(["Second draft"]);

    // When the controlled value is NOT edited during send, completing send clears it to "".
    fireEvent.click(view.getByRole("button", { name: "Send" }));
    await act(async () => {
      finishSecond();
    });
    renderControlled(view);
    expect(value).toBe("");
    expect(field.value).toBe("");
  });

  test("recalculates overflow when textarea dimensions change via ResizeObserver", () => {
    const callbacks: ResizeObserverCallback[] = [];
    const originalRO = globalThis.ResizeObserver;
    class MockRO implements ResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        callbacks.push(cb);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    Object.defineProperty(globalThis, "ResizeObserver", { value: MockRO, configurable: true });
    try {
      const view = render(
        <Composer defaultValue="Long draft that wraps when narrowed" onSend={() => {}} />,
      );
      const field = view.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
      expect(view.queryByRole("button", { name: "Expand message" })).toBeNull();

      Object.defineProperty(field, "scrollHeight", { value: 200, configurable: true });
      Object.defineProperty(field, "clientHeight", { value: 120, configurable: true });
      act(() => {
        for (const cb of callbacks) cb([], {} as ResizeObserver);
      });
      expect(view.getByRole("button", { name: "Expand message" })).not.toBeNull();
    } finally {
      Object.defineProperty(globalThis, "ResizeObserver", {
        value: originalRO,
        configurable: true,
      });
    }
  });
});
