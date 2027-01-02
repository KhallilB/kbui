import { afterEach, describe, expect, test } from "bun:test";
import { createDraftController, type DraftPaste } from "@kb.ui/chat-core";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { Composer, type ComposerSendPayload } from "./Composer";
import { PasteChip } from "./PasteChip";
import { Root } from "./Root";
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

function pasteText(field: HTMLTextAreaElement, text: string) {
  const ev = new Event("paste", { bubbles: true, cancelable: true }) as ClipboardEvent;
  Object.defineProperty(ev, "clipboardData", { value: { getData: () => text } });
  act(() => {
    field.dispatchEvent(ev);
  });
  return ev;
}

describe("PasteChip", () => {
  test("AC-001: long paste (>12 lines or >1,200 chars) becomes a chip, announces politely, opens via callback, and removing returns focus to the message field", () => {
    const controller = createDraftController();
    const opened: DraftPaste[] = [];
    const view = render(
      <Root>
        <Composer
          controller={controller}
          onOpenPaste={(paste) => {
            opened.push(paste);
          }}
          onSend={() => {}}
        />
      </Root>,
    );

    const field = view.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    field.focus();

    // >12 lines becomes a chip with line count and polite announcement.
    const multiline = Array.from({ length: 15 }, (_, i) => `line ${i + 1}`).join("\n");
    const ev1 = pasteText(field, multiline);
    expect(ev1.defaultPrevented).toBe(true);
    expect(controller.getSnapshot().pastes).toHaveLength(1);

    const openBtn = view.getByRole("button", { name: "Pasted text, 15 lines" });
    expect(openBtn.classList.contains("kb-chat-chip-open")).toBe(true);
    expect(openBtn.textContent).toBe("Pasted text");
    expect(view.getByText("15 lines")).not.toBeNull();
    expect(view.container.querySelector('[role="status"]')?.textContent).toBe(
      "Pasted text added, 15 lines.",
    );

    fireEvent.click(openBtn);
    expect(opened).toHaveLength(1);
    expect(opened[0]?.text).toBe(multiline);

    // Removing the chip deletes it from the controller and returns focus to the message field.
    const removeBtn = view.getByRole("button", { name: "Remove Pasted text" });
    removeBtn.focus();
    fireEvent.click(removeBtn);
    expect(controller.getSnapshot().pastes).toHaveLength(0);
    expect(view.queryByRole("button", { name: "Pasted text, 15 lines" })).toBeNull();
    expect(document.activeElement).toBe(field);

    // >1,200 chars on a single line becomes a chip with word count and polite announcement.
    const longSingleLine = Array.from({ length: 220 }, (_, i) => `token${i}`).join(" ");
    expect(longSingleLine.length).toBeGreaterThan(1200);
    const ev2 = pasteText(field, longSingleLine);
    expect(ev2.defaultPrevented).toBe(true);
    expect(view.getByRole("button", { name: "Pasted text, 220 words" })).not.toBeNull();
    expect(view.getByText("220 words")).not.toBeNull();
    expect(view.container.querySelector('[role="status"]')?.textContent).toBe(
      "Pasted text added, 220 words.",
    );
  });

  test("AC-004: SentMessage renders its pastes as read-only chips with no Remove button", () => {
    const sent: ComposerSendPayload[] = [];
    const opened: DraftPaste[] = [];
    const longText = Array.from({ length: 14 }, (_, i) => `const row${i} = ${i};`).join("\n");

    const composerView = render(
      <Composer
        onSend={(payload) => {
          sent.push(payload);
        }}
      />,
    );
    const field = composerView.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    fireEvent.input(field, { target: { value: "Check this log" } });
    pasteText(field, longText);
    fireEvent.click(composerView.getByRole("button", { name: "Send" }));
    expect(sent).toHaveLength(1);
    expect(sent[0]?.pastes).toHaveLength(1);
    cleanup();

    const pastes = sent[0]?.pastes ?? [];
    const msgView = render(
      <SentMessage
        text="Check this log"
        pastes={pastes}
        onOpenPaste={(paste) => {
          opened.push(paste);
        }}
      />,
    );

    const openBtn = msgView.getByRole("button", { name: "Pasted text, 14 lines" });
    expect(openBtn.classList.contains("kb-chat-chip-open")).toBe(true);
    expect(msgView.getByText("14 lines")).not.toBeNull();
    expect(msgView.queryByRole("button", { name: /Remove/i })).toBeNull();

    fireEvent.click(openBtn);
    expect(opened).toEqual([...pastes]);
  });

  test("PasteChip omits open button when onOpen is not provided", () => {
    const paste: DraftPaste = { id: "p-1", text: "a\n".repeat(15), summary: "15 lines" };
    const view = render(<PasteChip paste={paste} />);
    expect(view.getByText("Pasted text")).not.toBeNull();
    expect(view.getByText("15 lines")).not.toBeNull();
    expect(view.queryByRole("button")).toBeNull();
  });
});
