import { afterEach, describe, expect, mock, test } from "bun:test";
import { cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { Chat } from "./Chat";
import { ChatMarker } from "./ChatMarker";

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

afterEach(cleanup);

describe("ChatMarker (KBW-080)", () => {
  test("AC-001: says the first chat is unchanged, Go back calls host, and without onBack only words show", () => {
    expect(Chat.Marker).toBe(ChatMarker);

    const onBack = mock(() => {});
    const view = render(<ChatMarker onBack={onBack} />);

    const marker = view.container.querySelector<HTMLElement>(".kb-chat-break");
    expect(marker).not.toBeNull();
    expect(marker?.getAttribute("data-role")).toBe("other");
    expect(view.getByText("New chat from this answer. The first one is unchanged.")).not.toBeNull();

    const backBtn = view.getByRole("button", { name: "Go back" });
    expect(backBtn.getAttribute("data-variant")).toBe("ghost");
    expect(backBtn.getAttribute("data-size")).toBe("sm");
    fireEvent.click(backBtn);
    expect(onBack).toHaveBeenCalledTimes(1);

    // Without onBack, only the words show and no button renders.
    view.rerender(<ChatMarker />);
    expect(view.getByText("New chat from this answer. The first one is unchanged.")).not.toBeNull();
    expect(view.queryByRole("button")).toBeNull();
  });

  test("supports carried-over context wording and custom children", () => {
    const view = render(<ChatMarker carriedOver={{ words: 120, rules: 2 }} />);
    expect(
      view.getByText(
        "New chat with 120 words and 2 rules carried over. The first one is unchanged.",
      ),
    ).not.toBeNull();

    view.rerender(<ChatMarker>Custom branch notice. Original thread kept.</ChatMarker>);
    expect(view.getByText("Custom branch notice. Original thread kept.")).not.toBeNull();
  });

  test("announces new chat on mount and back in first chat on Go back via Root live region", () => {
    const onBack = mock(() => {});
    const view = render(
      <Chat.Root>
        <ChatMarker onBack={onBack} />
      </Chat.Root>,
    );

    const status = view.getByRole("status");
    expect(status.textContent).toBe("New chat from this answer.");

    fireEvent.click(view.getByRole("button", { name: "Go back" }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(status.textContent).toBe("Back in the first chat.");
  });
});
