import { afterEach, describe, expect, test } from "bun:test";
import { createDraftController, type DraftPaste } from "@kb.ui/chat-core";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import * as React from "react";
import { Composer } from "./Composer";
import { PasteView } from "./PasteView";
import { type ChatDetail, Root } from "./Root";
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

const SAMPLE_TEXT = Array.from({ length: 15 }, (_, i) => `row ${i + 1}: value`).join("\n");
const SAMPLE_PASTE: DraftPaste = { id: "paste-1", text: SAMPLE_TEXT, summary: "15 lines" };

describe("PasteView", () => {
  test("renders unsent draft lead, recessed text, and Remove / Put in message actions; hides actions when sent", () => {
    const removed: string[] = [];
    const inlined: string[] = [];
    const view = render(
      <PasteView
        paste={SAMPLE_PASTE}
        onRemove={(id) => removed.push(id)}
        onPutInMessage={(id) => inlined.push(id)}
      />,
    );

    expect(view.getByText("15 lines. Goes with your message as it is.")).not.toBeNull();
    const pre = view.container.querySelector<HTMLPreElement>(".kb-chat-pasted");
    expect(pre?.textContent).toBe(SAMPLE_TEXT);
    expect(pre?.getAttribute("tabindex")).toBe("0");

    fireEvent.click(view.getByRole("button", { name: "Remove" }));
    fireEvent.click(view.getByRole("button", { name: "Put in message" }));
    expect(removed).toEqual(["paste-1"]);
    expect(inlined).toEqual(["paste-1"]);

    view.rerender(
      <PasteView
        paste={SAMPLE_PASTE}
        sent
        onRemove={(id) => removed.push(id)}
        onPutInMessage={(id) => inlined.push(id)}
      />,
    );
    expect(view.getByText("15 lines. Sent as it is.")).not.toBeNull();
    expect(view.queryByRole("button", { name: "Remove" })).toBeNull();
    expect(view.queryByRole("button", { name: "Put in message" })).toBeNull();
  });

  test("AC-002: closing returns focus to the chip; Put in message inlines at cursor and focuses field; Remove removes paste and focuses field", () => {
    const controller = createDraftController({
      text: "before after",
      pastes: [SAMPLE_PASTE],
    });
    const sentPaste: DraftPaste = { id: "paste-sent", text: SAMPLE_TEXT, summary: "15 lines" };

    function Harness() {
      const [open, setOpen] = React.useState<{ paste: DraftPaste; sent: boolean } | null>(null);
      const cursorRef = React.useRef<number>(7);

      const detail: ChatDetail | null = open
        ? {
            key: `paste-${open.paste.id}`,
            title: "Pasted text",
            backTo: "message",
            sheet: true,
            returnFocusTo: `paste-${open.paste.id}`,
            content: (
              <PasteView
                paste={open.paste}
                sent={open.sent}
                onRemove={(id) => {
                  controller.removePaste(id);
                  setOpen(null);
                }}
                onPutInMessage={(id) => {
                  controller.inlinePaste(id, cursorRef.current);
                  setOpen(null);
                }}
              />
            ),
          }
        : null;

      return (
        <Root detail={detail} onCloseDetail={() => setOpen(null)}>
          <div className="kb-chat-thread">
            <SentMessage
              text="Earlier message"
              pastes={[sentPaste]}
              onOpenPaste={(paste) => setOpen({ paste, sent: true })}
            />
          </div>
          <Composer
            controller={controller}
            onOpenPaste={(paste) => setOpen({ paste, sent: false })}
            onSend={() => {}}
          />
        </Root>
      );
    }

    const view = render(<Harness />);
    const root = view.container.querySelector<HTMLElement>(".kb-chat");
    const field = view.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    const composerChip = view.container.querySelector<HTMLButtonElement>(
      '[data-origin="paste-paste-1"]',
    );
    expect(composerChip).not.toBeNull();
    if (!composerChip) return;

    // Open from composer chip -> narrow sheet opens -> Back returns focus to chip.
    fireEvent.click(composerChip);
    expect(root?.getAttribute("data-sheet")).toBe("true");
    const backBtn = view.getByRole("button", { name: "Back to message" });
    fireEvent.click(backBtn);
    expect(root?.getAttribute("data-pane")).toBe("closed");
    expect(document.activeElement).toBe(composerChip);

    // Open again -> Escape returns focus to chip.
    fireEvent.click(composerChip);
    const pane = view.container.querySelector<HTMLElement>(".kb-chat-pane");
    expect(pane).not.toBeNull();
    act(() => {
      fireEvent.keyDown(pane as HTMLElement, { key: "Escape" });
    });
    expect(root?.getAttribute("data-pane")).toBe("closed");
    expect(document.activeElement).toBe(composerChip);

    // Open again -> Put in message inserts at cursor (7), removes chip, closes view, focuses field.
    fireEvent.click(composerChip);
    fireEvent.click(view.getByRole("button", { name: "Put in message" }));
    expect(root?.getAttribute("data-pane")).toBe("closed");
    expect(controller.getSnapshot().pastes).toHaveLength(0);
    expect(controller.getSnapshot().text).toBe(`before ${SAMPLE_TEXT}after`);
    expect(document.activeElement).toBe(field);

    // Add another paste -> open -> Remove deletes paste, closes view, focuses field.
    let second!: DraftPaste;
    act(() => {
      second = controller.addPaste(SAMPLE_TEXT);
    });
    const secondChip = view.container.querySelector<HTMLButtonElement>(
      `[data-origin="paste-${second.id}"]`,
    );
    expect(secondChip).not.toBeNull();
    fireEvent.click(secondChip as HTMLButtonElement);
    fireEvent.click(view.getByRole("button", { name: "Remove" }));
    expect(root?.getAttribute("data-pane")).toBe("closed");
    expect(controller.getSnapshot().pastes).toHaveLength(0);
    expect(document.activeElement).toBe(field);

    // Sent paste opens read-only with no actions and returns focus to sent chip on Back.
    const sentChip = view.container.querySelector<HTMLButtonElement>(
      '[data-origin="paste-paste-sent"]',
    );
    expect(sentChip).not.toBeNull();
    fireEvent.click(sentChip as HTMLButtonElement);
    expect(view.getByText("15 lines. Sent as it is.")).not.toBeNull();
    expect(view.queryByRole("button", { name: "Remove" })).toBeNull();
    expect(view.queryByRole("button", { name: "Put in message" })).toBeNull();
    fireEvent.click(view.getByRole("button", { name: "Back to message" }));
    expect(document.activeElement).toBe(sentChip);
  });
});
