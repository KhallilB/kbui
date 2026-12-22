import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef, useState } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Textarea } from "./Textarea";

afterEach(cleanup);

describe("Textarea", () => {
  test("associates label with native textarea and sets default rows and vertical resize", () => {
    render(<Textarea label="Release notes" placeholder="Summarize changes" />);
    const control = screen.getByLabelText("Release notes") as HTMLTextAreaElement;
    expect(control.tagName).toBe("TEXTAREA");
    expect(control.rows).toBe(4);
    expect(control.placeholder).toBe("Summarize changes");
    expect(control.closest(".kb-textarea")?.getAttribute("data-resize")).toBe("vertical");
  });

  test("visually hides the label while keeping the accessible name", () => {
    render(<Textarea label="Internal comment" visuallyHidden />);
    const control = screen.getByLabelText("Internal comment");
    const label = control.closest(".kb-textarea")?.querySelector(".kb-textarea-label");
    expect(label?.classList.contains("kb-sr-only")).toBe(true);
  });

  test("wires description and error into aria-describedby and sets invalid state", () => {
    render(
      <Textarea
        label="Summary"
        description="Plain text up to 500 characters."
        error="Enter a summary before publishing."
        aria-describedby="external-note"
      />,
    );
    const control = screen.getByLabelText("Summary");
    expect(control.getAttribute("aria-invalid")).toBe("true");
    expect(control.closest(".kb-textarea")?.hasAttribute("data-invalid")).toBe(true);

    const describedBy = control.getAttribute("aria-describedby") ?? "";
    expect(describedBy).toContain("external-note");
    const ids = describedBy.split(" ").filter((id) => id !== "external-note");
    expect(ids).toHaveLength(2);
    expect(document.getElementById(ids[0] ?? "")?.textContent).toBe(
      "Plain text up to 500 characters.",
    );
    expect(document.getElementById(ids[1] ?? "")?.textContent).toBe(
      "Enter a summary before publishing.",
    );

    render(<Textarea label="Grammar check" aria-invalid="grammar" />);
    const grammarControl = screen.getByLabelText("Grammar check");
    expect(grammarControl.getAttribute("aria-invalid")).toBe("grammar");
    expect(grammarControl.closest(".kb-textarea")?.hasAttribute("data-invalid")).toBe(true);
  });

  test("calls onChange and onValueChange when edited", () => {
    const onValueChange = vi.fn();
    function Controlled() {
      const [value, setValue] = useState("Initial");
      return (
        <Textarea
          label="Notes"
          value={value}
          onValueChange={(next) => {
            onValueChange(next);
            setValue(next);
          }}
        />
      );
    }

    render(<Controlled />);
    const control = screen.getByLabelText("Notes") as HTMLTextAreaElement;
    fireEvent.change(control, { target: { value: "Updated notes" } });
    expect(onValueChange).toHaveBeenCalledWith("Updated notes");
    expect(control.value).toBe("Updated notes");
  });

  test("applies resize, disabled, readOnly, ref and form submission", () => {
    const ref = createRef<HTMLTextAreaElement>();
    const { container } = render(
      <form>
        <Textarea
          ref={ref}
          label="Webhook payload"
          name="payload"
          defaultValue='{"ok":true}'
          rows={6}
          resize="none"
          readOnly
        />
        <Textarea label="Archived note" name="archived" defaultValue="skip" disabled />
      </form>,
    );

    const payload = screen.getByLabelText("Webhook payload") as HTMLTextAreaElement;
    expect(ref.current).toBe(payload);
    expect(payload.rows).toBe(6);
    expect(payload.readOnly).toBe(true);
    expect(payload.closest(".kb-textarea")?.getAttribute("data-resize")).toBe("none");
    expect(payload.closest(".kb-textarea")?.hasAttribute("data-readonly")).toBe(true);

    const archived = screen.getByLabelText("Archived note") as HTMLTextAreaElement;
    expect(archived.disabled).toBe(true);
    expect(archived.closest(".kb-textarea")?.hasAttribute("data-disabled")).toBe(true);

    const form = container.querySelector("form");
    if (!form) throw new Error("Expected form element");
    const data = new FormData(form);
    expect(data.get("payload")).toBe('{"ok":true}');
    expect(data.get("archived")).toBeNull();
  });
});

describe("Textarea submit shortcut", () => {
  afterEach(() => vi.restoreAllMocks());

  const onPlatform = (platform: string) =>
    vi.spyOn(navigator, "platform", "get").mockReturnValue(platform);

  test.each([
    ["MacIntel", { metaKey: true }, true],
    ["iPhone", { metaKey: true }, true],
    ["MacIntel", { ctrlKey: true }, false],
    ["Win32", { ctrlKey: true }, true],
    ["Linux x86_64", { metaKey: true }, false],
    ["MacIntel", { metaKey: true, ctrlKey: true }, false],
    ["Win32", { metaKey: true, ctrlKey: true }, false],
    ["Win32", {}, false],
    ["Win32", { shiftKey: true }, false],
    ["Win32", { ctrlKey: true, shiftKey: true }, false],
    ["Win32", { ctrlKey: true, altKey: true }, false],
    ["Win32", { ctrlKey: true, isComposing: true }, false],
    ["Win32", { ctrlKey: true, keyCode: 229 }, false],
    ["Win32", { ctrlKey: true, repeat: true }, false],
  ])("on %s, Enter with %o submits: %s", (platform, init, fires) => {
    onPlatform(platform);
    const onSubmit = vi.fn();
    const onKeyDown = vi.fn();
    render(
      <Textarea
        label="Reply"
        defaultValue="Ship it"
        onKeyDown={onKeyDown}
        onSubmitShortcut={onSubmit}
      />,
    );

    const allowed = fireEvent.keyDown(screen.getByLabelText("Reply"), { key: "Enter", ...init });

    expect(onSubmit.mock.calls.map(([value]) => value)).toEqual(fires ? ["Ship it"] : []);
    expect(allowed).toBe(!fires);
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  test("stays quiet when disabled, read-only, or already handled by the caller", () => {
    onPlatform("Win32");
    const onSubmit = vi.fn();
    render(
      <>
        <Textarea label="Disabled" disabled onSubmitShortcut={onSubmit} />
        <fieldset disabled>
          <Textarea label="Grouped" onSubmitShortcut={onSubmit} />
        </fieldset>
        <Textarea label="Read only" readOnly onSubmitShortcut={onSubmit} />
        <Textarea
          label="Handled"
          onKeyDown={(event) => event.preventDefault()}
          onSubmitShortcut={onSubmit}
        />
      </>,
    );
    for (const label of ["Disabled", "Grouped", "Read only", "Handled"]) {
      fireEvent.keyDown(screen.getByLabelText(label), { key: "Enter", ctrlKey: true });
    }
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test.each([
    ["MacIntel", "Meta+Enter"],
    ["Win32", "Control+Enter"],
  ])("advertises the one shortcut that works on %s, server-rendered or not", (platform, keys) => {
    onPlatform(platform);
    const onError = vi.spyOn(console, "error");
    const field = <Textarea label="Reply" onSubmitShortcut={() => {}} />;
    const container = document.createElement("div");
    container.innerHTML = renderToString(field);
    document.body.append(container);
    render(field, { container, hydrate: true });
    expect(screen.getByLabelText("Reply").getAttribute("aria-keyshortcuts")).toBe(keys);
    expect(onError).not.toHaveBeenCalled();
  });

  test("advertises the shortcut only when a handler exists", () => {
    onPlatform("Win32");
    render(
      <>
        <Textarea label="Sends" aria-keyshortcuts="Alt+S" onSubmitShortcut={() => {}} />
        <Textarea label="Passes" aria-keyshortcuts="Alt+S" />
        <Textarea label="Plain" />
      </>,
    );
    const shortcuts = (label: string) =>
      screen.getByLabelText(label).getAttribute("aria-keyshortcuts");
    expect(shortcuts("Sends")).toBe("Control+Enter");
    expect(shortcuts("Passes")).toBe("Alt+S");
    expect(shortcuts("Plain")).toBeNull();
    // Without a handler the key is left for the surrounding app.
    const plain = screen.getByLabelText("Plain");
    expect(fireEvent.keyDown(plain, { key: "Enter", ctrlKey: true })).toBe(true);
  });
});

describe("Textarea autoGrow", () => {
  let contentHeight = 80;
  let width = 300;
  let supported = false;
  const resized = new Set<() => void>();

  beforeEach(() => {
    contentHeight = 80;
    width = 300;
    supported = false;
    vi.stubGlobal("CSS", { supports: () => supported });
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private callback: () => void) {}
        observe() {
          resized.add(this.callback);
        }
        disconnect() {
          resized.delete(this.callback);
        }
      },
    );
    vi.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get").mockImplementation(
      () => contentHeight,
    );
    vi.spyOn(HTMLTextAreaElement.prototype, "offsetWidth", "get").mockImplementation(() => width);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    resized.clear();
    Reflect.deleteProperty(document, "fonts");
  });

  const border = { borderTop: "1px solid", borderBottom: "1px solid" };
  const control = () => screen.getByLabelText("Message") as HTMLTextAreaElement;

  test("measures on mount and follows typing and parent value updates", () => {
    const view = render(<Textarea label="Message" autoGrow style={border} />);
    expect(control().style.height).toBe("82px");

    contentHeight = 120;
    fireEvent.input(control(), { target: { value: "typed" } });
    expect(control().style.height).toBe("122px");

    contentHeight = 40;
    view.rerender(<Textarea label="Message" autoGrow style={border} value="" readOnly />);
    expect(control().style.height).toBe("42px");
  });

  test("remeasures after a form reset and after the width changes", async () => {
    render(
      <form>
        <Textarea label="Message" autoGrow />
      </form>,
    );

    contentHeight = 50;
    fireEvent.reset(control().form as HTMLFormElement);
    await waitFor(() => expect(control().style.height).toBe("50px"));

    contentHeight = 90;
    width = 200;
    for (const notify of resized) notify();
    await waitFor(() => expect(control().style.height).toBe("90px"));
  });

  test("measures without the collapsed control's scrollbar and keeps the caller overflow", () => {
    // A classic scrollbar narrows the text, so unhidden overflow measures extra lines.
    vi.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get").mockImplementation(function (
      this: HTMLTextAreaElement,
    ) {
      return this.style.overflowY === "hidden" ? contentHeight : contentHeight * 2;
    });
    render(<Textarea label="Message" autoGrow style={{ overflowY: "scroll" }} />);
    expect(control().style.height).toBe("80px");
    expect(control().style.overflowY).toBe("scroll");
  });

  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

  test("ignores other forms' resets and height-only resizes, and follows width both ways", async () => {
    render(
      <>
        <form>
          <Textarea label="Message" autoGrow />
        </form>
        <form aria-label="Other" />
      </>,
    );
    contentHeight = 50;
    fireEvent.reset(screen.getByRole("form", { name: "Other" }));
    for (const notify of resized) notify();
    await nextFrame();
    expect(control().style.height).toBe("80px");

    for (const next of [200, 300]) {
      contentHeight = next;
      width = next;
      for (const notify of resized) notify();
      await waitFor(() => expect(control().style.height).toBe(`${next}px`));
    }
  });

  test("remeasures once React has restored a rejected controlled edit", async () => {
    vi.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get").mockImplementation(function (
      this: HTMLTextAreaElement,
    ) {
      return this.value ? 80 : 40;
    });
    render(<Textarea label="Message" autoGrow value="" onChange={() => {}} />);
    fireEvent.input(control(), { target: { value: "rejected" } });
    await waitFor(() => expect(control().style.height).toBe("40px"));
  });

  test("drops a pending measurement when turned off", async () => {
    const view = render(
      <form>
        <Textarea label="Message" autoGrow />
      </form>,
    );
    fireEvent.reset(control().form as HTMLFormElement);
    fireEvent.reset(control().form as HTMLFormElement);
    view.rerender(
      <form>
        <Textarea label="Message" />
      </form>,
    );
    await nextFrame();
    expect(control().style.height).toBe("");
  });

  test("turns drag resizing off, since a dragged height would be overwritten", () => {
    render(<Textarea label="Message" autoGrow resize="both" />);
    expect(control().closest(".kb-textarea")?.getAttribute("data-resize")).toBe("none");
  });

  test("remeasures when a web font finishes loading", async () => {
    const fonts = new EventTarget();
    Object.defineProperty(document, "fonts", { configurable: true, value: fonts });
    render(<Textarea label="Message" autoGrow />);
    contentHeight = 96;
    fonts.dispatchEvent(new Event("loadingdone"));
    await waitFor(() => expect(control().style.height).toBe("96px"));
  });

  test("forgets its height once turned off, so a later dragged one survives", () => {
    const view = render(<Textarea label="Message" autoGrow />);
    view.rerender(<Textarea label="Message" />);
    control().style.height = "200px";
    view.rerender(<Textarea label="Message" description="Still here" />);
    expect(control().style.height).toBe("200px");
  });

  test("stops listening for resets and font loads once turned off", async () => {
    const fonts = new EventTarget();
    Object.defineProperty(document, "fonts", { configurable: true, value: fonts });
    const view = (autoGrow: boolean) => (
      <form>
        <Textarea label="Message" autoGrow={autoGrow} />
      </form>
    );
    const { rerender } = render(view(true));
    rerender(view(false));
    control().style.height = "200px";
    fireEvent.reset(control().form as HTMLFormElement);
    fonts.dispatchEvent(new Event("loadingdone"));
    await new Promise(requestAnimationFrame);
    expect(control().style.height).toBe("200px");
  });

  test("does not measure over a caller-set block size", () => {
    render(<Textarea label="Message" autoGrow style={{ blockSize: 200 }} />);
    expect(control().style.height).toBe("");
  });

  test("leaves a dragged height alone without autoGrow", () => {
    const view = render(<Textarea label="Message" />);
    control().style.height = "200px";
    view.rerender(<Textarea label="Message" description="Still here" />);
    expect(control().style.height).toBe("200px");
  });

  test("removes its height when turned off and keeps the caller ref and style", () => {
    const ref = createRef<HTMLTextAreaElement>();
    const view = render(<Textarea ref={ref} label="Message" autoGrow style={{ color: "red" }} />);
    expect(ref.current).toBe(control());
    expect(control().style.height).toBe("80px");

    view.rerender(<Textarea ref={ref} label="Message" style={{ color: "red" }} />);
    expect(control().style.height).toBe("");
    expect(control().style.color).toBe("red");
  });

  test("keeps a caller height that equals the measured one", () => {
    const view = render(<Textarea label="Message" autoGrow />);
    view.rerender(<Textarea label="Message" autoGrow style={{ height: 80 }} />);
    expect(control().style.height).toBe("80px");
  });

  test("removes its height when the browser reads it back rounded", () => {
    contentHeight = 81.333334;
    const view = render(<Textarea label="Message" autoGrow />);
    control().style.height = "81.3333px";
    view.rerender(<Textarea label="Message" />);
    expect(control().style.height).toBe("");
  });

  test("leaves a caller-set height alone", () => {
    const view = render(<Textarea label="Message" autoGrow />);
    view.rerender(<Textarea label="Message" autoGrow style={{ height: 200 }} />);
    expect(control().style.height).toBe("200px");
  });

  test("does no measuring when the browser supports field-sizing", () => {
    supported = true;
    render(<Textarea label="Message" autoGrow />);
    fireEvent.input(control(), { target: { value: "typed" } });
    expect(control().style.height).toBe("");
    expect(resized.size).toBe(0);
  });

  test.each([
    [{ rows: 2, maxRows: 6 }, "2", "6"],
    [{ rows: 4, maxRows: 2 }, "4", "4"],
    [{ rows: 1 }, "1", ""],
  ])("hands %o to CSS as a floor of %s and a cap of %s rows", (props, floor, cap) => {
    render(<Textarea label="Message" autoGrow {...props} />);
    expect(control().style.getPropertyValue("--_kb-textarea-rows")).toBe(floor);
    expect(control().style.getPropertyValue("--_kb-textarea-max-rows")).toBe(cap);
  });

  test("renders on the server without browser APIs", () => {
    vi.stubGlobal("CSS", undefined);
    vi.stubGlobal("ResizeObserver", undefined);
    vi.stubGlobal("navigator", undefined);
    const html = renderToString(
      <Textarea label="Message" autoGrow maxRows={4} onSubmitShortcut={() => {}} />,
    );
    expect(html).toContain("data-autogrow");
  });
});
