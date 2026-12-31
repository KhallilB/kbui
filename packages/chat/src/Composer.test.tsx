import { afterEach, describe, expect, test } from "bun:test";
import { createDraftController, type NavTarget } from "@kb.ui/chat-core";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { Composer, type ComposerFile, type ComposerSendPayload } from "./Composer";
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
  test("delegates draft state to createDraftController, handles selection prompt, and preserves draft on error/conflict", async () => {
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

    // Typing updates the controller.
    fireEvent.input(field, { target: { value: "Review migration" } });
    expect(controller.getSnapshot().text).toBe("Review migration");
    expect(sendBtn.getAttribute("aria-disabled")).toBe("false");

    // Mid-draft host selection change sets selectionPrompt on controller and blocks Send until resolved.
    act(() => {
      controller.setHostSelection(targetB);
    });
    expect(controller.getSnapshot().selectionPrompt).not.toBeNull();
    expect(sendBtn.getAttribute("aria-disabled")).toBe("true");

    act(() => {
      controller.keepSelection();
    });
    expect(controller.getSnapshot().selectionPrompt).toBeNull();
    expect(controller.getSnapshot().selection).toEqual(targetA);
    expect(sendBtn.getAttribute("aria-disabled")).toBe("false");

    // Attach a file before failing send to verify attachments are preserved too.
    const fileInput = view.container.querySelector<HTMLInputElement>('input[type="file"]');
    const sampleFile = new File(["hello"], "schema.sql", { type: "text/plain" });
    if (fileInput) {
      Object.defineProperty(fileInput, "files", { value: [sampleFile], configurable: true });
      fireEvent.change(fileInput);
    }
    expect(view.getByText("schema.sql")).not.toBeNull();

    // Failed send preserves draft + attachment and announces failure.
    await act(async () => {
      fireEvent.click(sendBtn);
    });
    expect(sent.length).toBe(1);
    expect(sent[0]?.selection).toEqual(targetA);
    expect(controller.getSnapshot().sendStatus).toBe("failed");
    expect(field.value).toBe("Review migration");
    expect(view.getByText("schema.sql")).not.toBeNull();
    expect(view.container.querySelector('[role="status"]')?.textContent).toBe(
      "Your message didn’t send. It’s still here.",
    );

    // Conflict preserves draft + attachment and shows "Your draft is still here." hint.
    shouldFail = "conflict";
    await act(async () => {
      fireEvent.click(sendBtn);
    });
    expect(controller.getSnapshot().sendStatus).toBe("conflict");
    expect(field.value).toBe("Review migration");
    expect(view.getByText("schema.sql")).not.toBeNull();
    expect(view.container.querySelector(".kb-chat-hint")?.textContent).toBe(
      "Your draft is still here.",
    );

    // Successful send clears draft and attachments.
    shouldFail = "none";
    await act(async () => {
      fireEvent.click(sendBtn);
    });
    expect(controller.getSnapshot().sendStatus).toBe("idle");
    expect(field.value).toBe("");
    expect(view.queryByText("schema.sql")).toBeNull();
  });

  test("enforces IME-safe Enter, Shift+Enter newline, expand/shrink data-tall, Cmd/Ctrl+Enter, and Escape", () => {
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
    const dispatchKey = (init: KeyboardEventInit & { keyCode?: number }) => {
      const ev = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
      if (init.keyCode !== undefined)
        Object.defineProperty(ev, "keyCode", { value: init.keyCode, configurable: true });
      act(() => {
        field.dispatchEvent(ev);
      });
      return ev;
    };

    field.focus();
    fireEvent.input(field, { target: { value: "こんにちは" } });

    // IME composing Enter/Cmd+Enter (isComposing or keyCode 229) must never submit or preventDefault.
    expect(dispatchKey({ key: "Enter", isComposing: true }).defaultPrevented).toBe(false);
    expect(dispatchKey({ key: "Enter", keyCode: 229 }).defaultPrevented).toBe(false);
    expect(dispatchKey({ key: "Enter", metaKey: true, isComposing: true }).defaultPrevented).toBe(
      false,
    );
    expect(sent).toEqual([]);

    // Shift+Enter adds a newline without sending.
    expect(dispatchKey({ key: "Enter", shiftKey: true }).defaultPrevented).toBe(false);
    expect(sent).toEqual([]);

    // Plain Enter submits when collapsed.
    expect(dispatchKey({ key: "Enter" }).defaultPrevented).toBe(true);
    expect(sent).toEqual(["こんにちは"]);

    // Simulate overflowing multiline draft to reveal Expand button.
    Object.defineProperty(field, "scrollHeight", { value: 220, configurable: true });
    Object.defineProperty(field, "clientHeight", { value: 120, configurable: true });
    fireEvent.input(field, { target: { value: "Line 1\nLine 2\nLine 3\nLine 4" } });
    field.setSelectionRange(6, 6);

    const expandBtn = view.getByRole("button", { name: "Expand message" });
    expandBtn.focus();
    fireEvent.click(expandBtn);
    expect(dock?.getAttribute("data-tall")).toBe("true");
    expect(well?.getAttribute("data-tall")).toBe("true");
    expect(view.getByRole("textbox", { name: "Message" }) === field).toBe(true);
    expect(document.activeElement === field).toBe(true);
    expect(field.selectionStart).toBe(6);
    expect(Boolean(view.getByRole("button", { name: "Shrink message" }))).toBe(true);

    // Plain Enter in expanded field adds a line; composing Escape/Cmd+Enter do not act.
    expect(dispatchKey({ key: "Enter" }).defaultPrevented).toBe(false);
    dispatchKey({ key: "Escape", isComposing: true });
    expect(dock?.getAttribute("data-tall")).toBe("true");
    dispatchKey({ key: "Enter", ctrlKey: true, isComposing: true });
    expect(sent).toEqual(["こんにちは"]);

    // Escape shrinks expanded field while keeping same node, words, cursor, and focus.
    fireEvent.keyDown(field, { key: "Escape" });
    expect(dock?.getAttribute("data-tall")).toBe("false");
    expect(view.getByRole("textbox", { name: "Message" }) === field).toBe(true);
    expect(field.value).toBe("Line 1\nLine 2\nLine 3\nLine 4");
    expect(field.selectionStart).toBe(6);
    expect(document.activeElement === field).toBe(true);

    // Re-expand and submit with Ctrl+Enter, then again with Cmd+Return.
    fireEvent.click(view.getByRole("button", { name: "Expand message" }));
    expect(dock?.getAttribute("data-tall")).toBe("true");
    expect(dispatchKey({ key: "Enter", ctrlKey: true }).defaultPrevented).toBe(true);
    expect(sent).toEqual(["こんにちは", "Line 1\nLine 2\nLine 3\nLine 4"]);

    fireEvent.input(field, { target: { value: "Second expanded\ndraft" } });
    fireEvent.click(view.getByRole("button", { name: "Expand message" }));
    expect(dock?.getAttribute("data-tall")).toBe("true");
    expect(dispatchKey({ key: "Enter", metaKey: true }).defaultPrevented).toBe(true);
    expect(sent).toEqual([
      "こんにちは",
      "Line 1\nLine 2\nLine 3\nLine 4",
      "Second expanded\ndraft",
    ]);
  });

  test("handles long paste chips with undo and plain paste, and keeps @ and / as plain text", () => {
    const sent: ComposerSendPayload[] = [];
    const view = render(
      <Root>
        <Composer
          onSend={(p) => {
            sent.push(p);
          }}
        />
      </Root>,
    );
    const field = view.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;

    // @ and / stay plain text with no menu listbox.
    field.focus();
    fireEvent.input(field, { target: { value: "/review @alice" } });
    expect(field.value).toBe("/review @alice");
    expect(view.queryByRole("listbox")).toBeNull();

    // Long paste (>12 lines) converts into a paste chip and announces politely.
    const longCode = Array.from({ length: 15 }, (_, i) => `const x${i} = ${i};`).join("\n");
    const pasteEvent = new Event("paste", { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(pasteEvent, "clipboardData", {
      value: { getData: () => longCode },
    });
    act(() => {
      field.dispatchEvent(pasteEvent);
    });
    expect(pasteEvent.defaultPrevented).toBe(true);
    expect(Boolean(view.queryByText("Pasted text"))).toBe(true);
    expect(Boolean(view.queryByText("15 lines"))).toBe(true);
    expect(view.container.querySelector('[role="status"]')?.textContent).toBe(
      "Pasted text added, 15 lines.",
    );

    // Cmd/Ctrl+Z undoes the long paste chip; Shift+Cmd/Ctrl+Z redoes it.
    fireEvent.keyDown(field, { key: "z", ctrlKey: true });
    expect(view.queryByText("Pasted text")).toBeNull();
    fireEvent.keyDown(field, { key: "z", ctrlKey: true, shiftKey: true });
    expect(Boolean(view.queryByText("Pasted text"))).toBe(true);

    // Shift+Ctrl+V keeps next long paste inline (does not preventDefault).
    fireEvent.keyDown(field, { key: "v", ctrlKey: true, shiftKey: true });
    const plainPaste = new Event("paste", { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(plainPaste, "clipboardData", {
      value: { getData: () => longCode },
    });
    act(() => {
      field.dispatchEvent(plainPaste);
    });
    expect(plainPaste.defaultPrevented).toBe(false);

    // Sending carries the paste chip in payload.
    fireEvent.click(view.getByRole("button", { name: "Send" }));
    expect(sent[0]?.pastes.length).toBe(1);
    expect(sent[0]?.pastes[0]?.text).toBe(longCode);
  });

  test("handles drag-and-drop without navigation, keyboard file picker, and upload/retry states", () => {
    const retried: string[] = [];
    const added: File[][] = [];
    const view = render(
      <Composer
        onAddFiles={(files) => {
          added.push([...files]);
        }}
        onSend={() => {}}
      />,
    );
    const well = view.container.querySelector<HTMLElement>(".kb-chat-composer");
    expect(well).not.toBeNull();

    // Non-file text drag must not activate dropping state or Drop to attach hint.
    const textDrag = new Event("dragenter", { bubbles: true, cancelable: true });
    Object.defineProperty(textDrag, "dataTransfer", {
      value: { types: ["text/plain"], files: [] },
    });
    act(() => {
      well?.dispatchEvent(textDrag);
    });
    expect(well?.getAttribute("data-dropping")).toBe("false");
    expect(view.container.querySelector(".kb-chat-hint")?.textContent).toBe("");

    const droppedFile = new File(["diff"], "patch.diff", { type: "text/plain" });
    const dragEnter = new Event("dragenter", { bubbles: true, cancelable: true });
    Object.defineProperty(dragEnter, "dataTransfer", {
      value: { types: ["Files"], files: [droppedFile] },
    });
    act(() => {
      well?.dispatchEvent(dragEnter);
    });
    expect(well?.getAttribute("data-dropping")).toBe("true");
    expect(view.container.querySelector(".kb-chat-hint")?.textContent).toBe("Drop to attach");

    const dragOver = new Event("dragover", { bubbles: true, cancelable: true });
    Object.defineProperty(dragOver, "dataTransfer", {
      value: { types: ["Files"], files: [droppedFile] },
    });
    act(() => {
      well?.dispatchEvent(dragOver);
    });
    expect(dragOver.defaultPrevented).toBe(true);

    const drop = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(drop, "dataTransfer", {
      value: { types: ["Files"], files: [droppedFile] },
    });
    act(() => {
      well?.dispatchEvent(drop);
    });
    expect(drop.defaultPrevented).toBe(true);
    expect(well?.getAttribute("data-dropping")).toBe("false");
    expect(added[0]?.[0]?.name).toBe("patch.diff");
    expect(view.getByText("patch.diff")).not.toBeNull();

    // Keyboard equivalent Add files button triggers the hidden file input.
    const picker = view.container.querySelector<HTMLInputElement>('input[type="file"]');
    let pickerClicked = false;
    if (picker) {
      picker.click = () => {
        pickerClicked = true;
      };
    }
    fireEvent.click(view.getByRole("button", { name: "Add files" }));
    expect(pickerClicked).toBe(true);

    // Controlled uploading and failed files gate Send and show exact hints + retry.
    cleanup();
    const goingFiles: readonly ComposerFile[] = [
      { id: "f1", name: "trace.log", upload: 45 },
      { id: "f2", name: "over.bin", upload: 140 },
      { id: "f3", name: "neg.bin", upload: -10 },
      { id: "f4", name: "nan.bin", upload: Number.NaN },
    ];
    const uploadView = render(<Composer value="Check this" files={goingFiles} onSend={() => {}} />);
    expect(uploadView.getByRole("button", { name: "Send" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    expect(uploadView.container.querySelector(".kb-chat-hint")?.textContent).toBe(
      "Send is on once it uploads.",
    );
    expect(uploadView.getByText("45%")).not.toBeNull();
    expect(uploadView.getByText("100%")).not.toBeNull();
    expect(uploadView.getByText("0%")).not.toBeNull();
    expect(uploadView.queryByText(/NaN/)).toBeNull();

    const failedFiles: readonly ComposerFile[] = [
      { id: "f1", name: "trace.log", upload: "failed" },
    ];
    uploadView.rerender(
      <Composer
        value="Check this"
        files={failedFiles}
        onRetryFile={(id) => retried.push(id)}
        onSend={() => {}}
      />,
    );
    expect(uploadView.getByRole("button", { name: "Send" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    expect(uploadView.container.querySelector(".kb-chat-hint")?.textContent).toBe(
      "A file didn’t upload.",
    );
    fireEvent.click(uploadView.getByRole("button", { name: "Try trace.log again" }));
    expect(retried).toEqual(["f1"]);
  });

  test("gates Stop and Queue visibility on callbacks and shows Stopping while cancel is pending", () => {
    const queued: string[] = [];
    let stops = 0;

    // Without onStop or onQueue during a run, both Stop and Queue are hidden.
    const view = render(
      <Root>
        <Composer running onSend={() => {}} />
      </Root>,
    );
    expect(view.queryByRole("button", { name: "Stop" })).toBeNull();
    expect(view.queryByRole("button", { name: "Queue" })).toBeNull();
    expect(view.queryByRole("button", { name: "Send" })).toBeNull();

    // With onStop during a run and empty field: Stop stands alone.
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

    // Typing during run with onQueue shows Queue alongside Stop and submits to onQueue.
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

    // While stopping is pending, button reads "Stopping" and stays disabled.
    view.rerender(
      <Root>
        <Composer running stopping onStop={() => {}} onSend={() => {}} />
      </Root>,
    );
    const stoppingBtn = view.getByRole("button", { name: "Stopping" });
    expect(stoppingBtn.getAttribute("aria-disabled")).toBe("true");

    // Offline without onQueue hides Queue; offline with onQueue shows offline strip + Queue.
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

  test("preserves newly attached files during async send and returns focus on chip removal", async () => {
    let finishSend!: () => void;
    const sent: ComposerSendPayload[] = [];
    const view = render(
      <Composer
        onSend={(payload) => {
          sent.push(payload);
          return new Promise<void>((resolve) => {
            finishSend = resolve;
          });
        }}
      />,
    );
    const picker = view.container.querySelector<HTMLInputElement>('input[type="file"]');
    const firstFile = new File(["one"], "first.txt", { type: "text/plain" });
    if (picker) {
      Object.defineProperty(picker, "files", { value: [firstFile], configurable: true });
      fireEvent.change(picker);
    }
    expect(view.getByText("first.txt")).not.toBeNull();

    // Start async send, then attach second file while the first send is in flight.
    fireEvent.click(view.getByRole("button", { name: "Send" }));
    const secondFile = new File(["two"], "second.txt", { type: "text/plain" });
    if (picker) {
      Object.defineProperty(picker, "files", { value: [secondFile], configurable: true });
      fireEvent.change(picker);
    }
    await act(async () => {
      finishSend();
    });

    expect(sent[0]?.files.map((f) => f.name)).toEqual(["first.txt"]);
    expect(view.queryByText("first.txt")).toBeNull();
    expect(view.getByText("second.txt")).not.toBeNull();

    // Removing a chip removes it and returns focus to the message field.
    const field = view.getByRole("textbox", { name: "Message" });
    fireEvent.click(view.getByRole("button", { name: "Remove second.txt" }));
    expect(view.queryByText("second.txt")).toBeNull();
    expect(document.activeElement).toBe(field);
  });

  test("supports multi-paste undo/redo stack and preserves paste undo after typing returns to prior text", () => {
    const view = render(<Composer onSend={() => {}} />);
    const field = view.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    const pasteA = Array.from({ length: 14 }, (_, i) => `a-line-${i + 1}`).join("\n");
    const pasteB = Array.from({ length: 16 }, (_, i) => `b-line-${i + 1}`).join("\n");

    const doPaste = (text: string) => {
      const ev = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(ev, "clipboardData", { value: { getData: () => text } });
      act(() => {
        field.dispatchEvent(ev);
      });
    };

    fireEvent.input(field, { target: { value: "Base" } });
    doPaste(pasteA);
    doPaste(pasteB);
    expect(view.getByText("14 lines")).not.toBeNull();
    expect(view.getByText("16 lines")).not.toBeNull();

    // Typing after paste lets browser undo handle text while text differs, then restores paste undo once text returns.
    fireEvent.input(field, { target: { value: "Base + extra" } });
    const textUndo = new KeyboardEvent("keydown", {
      key: "z",
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      field.dispatchEvent(textUndo);
    });
    expect(textUndo.defaultPrevented).toBe(false);
    expect(view.getByText("16 lines")).not.toBeNull();

    // Simulate browser undo reverting text back to "Base", then Cmd+Z undoes pasteB then pasteA.
    fireEvent.input(field, { target: { value: "Base" } });
    fireEvent.keyDown(field, { key: "z", metaKey: true });
    expect(view.queryByText("16 lines")).toBeNull();
    expect(view.getByText("14 lines")).not.toBeNull();

    fireEvent.keyDown(field, { key: "z", metaKey: true });
    expect(view.queryByText("14 lines")).toBeNull();

    // Shift+Cmd+Z redoes pasteA then pasteB in order.
    fireEvent.keyDown(field, { key: "z", metaKey: true, shiftKey: true });
    expect(view.getByText("14 lines")).not.toBeNull();
    expect(view.queryByText("16 lines")).toBeNull();

    fireEvent.keyDown(field, { key: "z", metaKey: true, shiftKey: true });
    expect(view.getByText("16 lines")).not.toBeNull();
  });

  test("protects attachment-only drafts when host selection changes", () => {
    const controller = createDraftController({ selection: targetA });
    const view = render(<Composer controller={controller} onSend={() => {}} />);

    const picker = view.container.querySelector<HTMLInputElement>('input[type="file"]');
    const sampleFile = new File(["diff"], "only-file.diff", { type: "text/plain" });
    if (picker) {
      Object.defineProperty(picker, "files", { value: [sampleFile], configurable: true });
      fireEvent.change(picker);
    }
    expect(view.getByText("only-file.diff")).not.toBeNull();

    // Host selection change with empty text + attached file must raise selectionPrompt and gate Send.
    act(() => {
      controller.setHostSelection(targetB);
    });
    expect(controller.getSnapshot().selectionPrompt).toEqual({
      current: targetA,
      incoming: targetB,
    });
    expect(view.getByRole("button", { name: "Send" }).getAttribute("aria-disabled")).toBe("true");
  });

  test("preserves selection and selectionPrompt when an attachment is added while async send is in flight", async () => {
    let finishSend!: () => void;
    const controller = createDraftController({ text: "Ship it", selection: targetA });
    const view = render(
      <Composer
        controller={controller}
        onSend={() =>
          new Promise<void>((resolve) => {
            finishSend = resolve;
          })
        }
      />,
    );

    // Start async send, then attach a file without changing text and switch host selection to targetB.
    fireEvent.click(view.getByRole("button", { name: "Send" }));
    const picker = view.container.querySelector<HTMLInputElement>('input[type="file"]');
    const extraFile = new File(["extra"], "extra.log", { type: "text/plain" });
    if (picker) {
      Object.defineProperty(picker, "files", { value: [extraFile], configurable: true });
      fireEvent.change(picker);
    }
    act(() => {
      controller.setHostSelection(targetB);
    });
    await act(async () => {
      finishSend();
    });

    // Sent text clears, but targetA and selectionPrompt survive to protect extra.log.
    expect(controller.getSnapshot().text).toBe("");
    expect(view.getByText("extra.log")).not.toBeNull();
    expect(controller.getSnapshot().selection).toEqual(targetA);
    expect(controller.getSnapshot().selectionPrompt).toEqual({
      current: targetA,
      incoming: targetB,
    });
    expect(view.getByRole("button", { name: "Send" }).getAttribute("aria-disabled")).toBe("true");
  });

  test("rebases surviving paste undo/redo history after clearing sent text on async send", async () => {
    let finishSend!: () => void;
    const view = render(
      <Composer
        defaultValue="Initial message"
        onSend={() =>
          new Promise<void>((resolve) => {
            finishSend = resolve;
          })
        }
      />,
    );
    const field = view.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    const longPaste = Array.from({ length: 15 }, (_, i) => `paste-line-${i + 1}`).join("\n");

    // Start async send on nonempty text, then paste long text while send is in flight.
    fireEvent.click(view.getByRole("button", { name: "Send" }));
    const pasteEv = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(pasteEv, "clipboardData", { value: { getData: () => longPaste } });
    act(() => {
      field.dispatchEvent(pasteEv);
    });
    expect(view.getByText("15 lines")).not.toBeNull();

    // Resolving send clears sent text to "" while keeping the new paste chip undoable/redoable.
    await act(async () => {
      finishSend();
    });
    expect(field.value).toBe("");
    expect(view.getByText("15 lines")).not.toBeNull();

    fireEvent.keyDown(field, { key: "z", metaKey: true });
    expect(view.queryByText("15 lines") === null).toBe(true);

    fireEvent.keyDown(field, { key: "z", metaKey: true, shiftKey: true });
    expect(view.getByText("15 lines")).not.toBeNull();
  });

  test("preserves paste redo history across native text historyUndo and historyRedo", () => {
    const view = render(<Composer onSend={() => {}} />);
    const field = view.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    const longPaste = Array.from({ length: 14 }, (_, i) => `redo-line-${i + 1}`).join("\n");

    fireEvent.input(field, { target: { value: "Base" } });
    const pasteEv = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(pasteEv, "clipboardData", { value: { getData: () => longPaste } });
    act(() => {
      field.dispatchEvent(pasteEv);
    });
    expect(view.getByText("14 lines")).not.toBeNull();

    // Undo the paste chip (moves it to redo stack).
    fireEvent.keyDown(field, { key: "z", metaKey: true });
    expect(view.queryByText("14 lines") === null).toBe(true);

    // Native browser text undo ("Base" -> "") then text redo ("" -> "Base") must preserve paste redo.
    const dispatchNativeInput = (value: string, inputType: string) => {
      field.value = value;
      const ev = new Event("input", { bubbles: true });
      Object.defineProperty(ev, "inputType", { value: inputType });
      act(() => {
        field.dispatchEvent(ev);
      });
    };
    dispatchNativeInput("", "historyUndo");
    dispatchNativeInput("Base", "historyRedo");

    fireEvent.keyDown(field, { key: "z", metaKey: true, shiftKey: true });
    expect(view.queryByText("14 lines") !== null).toBe(true);
  });
});
