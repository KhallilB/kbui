import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { createRef, StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createToastManager, Toast, useToastManager } from "./Toast";

afterEach(() => vi.useRealTimers());

function setup(props: { timeout?: number; limit?: number } = {}) {
  const manager = createToastManager();
  const view = render(
    <Toast.Provider toastManager={manager} {...props}>
      <button type="button">Continue working</button>
      <Toast.Viewport placement="inline" />
    </Toast.Provider>,
  );
  return { manager, ...view };
}

describe("Toast", () => {
  test("renders named messages without moving focus and forwards viewport/ref/DOM props", () => {
    const manager = createToastManager();
    const ref = createRef<HTMLDivElement>();
    render(
      <Toast.Provider toastManager={manager}>
        <button type="button">Save</button>
        <Toast.Viewport
          ref={ref}
          placement="inline"
          aria-label="Project messages"
          data-testid="messages"
        />
      </Toast.Provider>,
    );
    screen.getByRole("button", { name: "Save" }).focus();
    act(() => manager.add({ title: "Saved", description: "All changes stored.", type: "success" }));
    const viewport = screen.getByRole("region", { name: "Project messages" });
    expect(ref.current).toBe(viewport);
    expect(viewport).toHaveAttribute("data-testid", "messages");
    expect(viewport).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("dialog", { name: "Saved" })).toHaveAccessibleDescription(
      "All changes stored.",
    );
    expect(screen.getByRole("dialog")).toHaveAttribute("data-tone", "success");
    expect(screen.getByRole("button", { name: "Save" })).toHaveFocus();
  });

  test("limits newest-first messages, makes overflow inert, and restores older persistent messages", () => {
    const { manager, container } = setup({ timeout: 0, limit: 2 });
    let newest = "";
    act(() => {
      manager.add({ title: "First" });
      manager.add({ title: "Second" });
      newest = manager.add({ title: "Third" });
    });
    expect([...container.querySelectorAll(".kb-toast-title")].map((el) => el.textContent)).toEqual([
      "Third",
      "Second",
      "First",
    ]);
    expect(screen.getByText("First").closest(".kb-toast")).toHaveAttribute("inert");
    act(() => manager.close(newest));
    expect(screen.getByText("First").closest(".kb-toast")).not.toHaveAttribute("inert");
  });

  test("dismisses after configured duration and keeps timeout=0 messages", () => {
    vi.useFakeTimers();
    const { manager } = setup({ timeout: 5000 });
    const onClose = vi.fn();
    act(() => {
      manager.add({ title: "Timed", onClose });
      manager.add({ title: "Persistent", timeout: 0 });
    });
    act(() => vi.advanceTimersByTime(4999));
    expect(onClose).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Persistent").closest(".kb-toast")).not.toHaveAttribute(
      "data-ending-style",
    );
  });

  test("pauses on hover and resumes remaining duration", () => {
    vi.useFakeTimers();
    const { manager } = setup({ timeout: 5000 });
    const onClose = vi.fn();
    act(() => manager.add({ title: "Saved", onClose }));
    act(() => vi.advanceTimersByTime(2000));
    fireEvent.mouseEnter(screen.getByRole("region"));
    act(() => vi.advanceTimersByTime(10000));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseLeave(screen.getByRole("region"));
    act(() => vi.advanceTimersByTime(2999));
    expect(onClose).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("keeps timers paused when adding more messages during hover", () => {
    vi.useFakeTimers();
    const { manager } = setup({ timeout: 5000 });
    act(() => manager.add({ title: "First" }));
    fireEvent.mouseEnter(screen.getByRole("region"));
    const onClose = vi.fn();
    act(() => manager.add({ title: "Second", onClose }));
    act(() => vi.advanceTimersByTime(10000));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseLeave(screen.getByRole("region"));
    act(() => vi.advanceTimersByTime(5000));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("pauses during window blur and resumes remaining time on focus", () => {
    vi.useFakeTimers();
    const { manager } = setup({ timeout: 5000 });
    const onClose = vi.fn();
    act(() => manager.add({ title: "Saved", onClose }));
    act(() => vi.advanceTimersByTime(2000));
    const ownerWindow = screen.getByRole("region").ownerDocument.defaultView;
    if (!ownerWindow) throw new Error("Missing viewport window");
    // JSDOM wraps Window targets differently; use native browser's composed path.
    const blur = new Event("blur");
    vi.spyOn(blur, "composedPath").mockReturnValue([ownerWindow]);
    act(() => ownerWindow.dispatchEvent(blur));
    act(() => vi.advanceTimersByTime(20000));
    expect(onClose).not.toHaveBeenCalled();
    const focus = new Event("focus");
    vi.spyOn(focus, "composedPath").mockReturnValue([ownerWindow]);
    act(() => ownerWindow.dispatchEvent(focus));
    act(() => vi.advanceTimersByTime(2999));
    expect(onClose).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("F6 pauses timers and Shift+Tab returns focus without dismissing", () => {
    vi.useFakeTimers();
    const { manager } = setup({ timeout: 5000 });
    const trigger = screen.getByRole("button", { name: "Continue working" });
    trigger.focus();
    const onClose = vi.fn();
    act(() => manager.add({ title: "Saved", onClose }));
    act(() => vi.advanceTimersByTime(2000));
    fireEvent.keyDown(trigger, { key: "F6" });
    expect(screen.getByRole("region")).toHaveFocus();
    act(() => vi.advanceTimersByTime(20000));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("region"), { key: "Tab", shiftKey: true });
    expect(trigger).toHaveFocus();
    act(() => vi.advanceTimersByTime(3000));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("provider limit changes recompute overflow without losing messages", () => {
    const manager = createToastManager();
    const view = render(
      <Toast.Provider toastManager={manager} timeout={0} limit={1}>
        <Toast.Viewport placement="inline" />
      </Toast.Provider>,
    );
    act(() => {
      manager.add({ title: "First" });
      manager.add({ title: "Second" });
    });
    expect(screen.getByText("First").closest(".kb-toast")).toHaveAttribute("inert");
    view.rerender(
      <Toast.Provider toastManager={manager} timeout={0} limit={2}>
        <Toast.Viewport placement="inline" />
      </Toast.Provider>,
    );
    expect(screen.getByText("First").closest(".kb-toast")).not.toHaveAttribute("inert");
  });

  test("all-message dismissal includes overflow and ignores missing IDs", () => {
    const { manager } = setup({ timeout: 0, limit: 1 });
    const first = vi.fn();
    const second = vi.fn();
    act(() => {
      manager.add({ title: "First", onClose: first });
      manager.add({ title: "Second", onClose: second });
    });
    act(() => {
      manager.close("missing");
      manager.update("missing", { title: "Ignored" });
    });
    expect(first).not.toHaveBeenCalled();
    act(() => manager.close());
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  test("renders an empty viewport on the server without document access", () => {
    expect(
      renderToString(
        <Toast.Provider>
          <Toast.Viewport placement="inline" />
        </Toast.Provider>,
      ),
    ).toContain("Notifications");
    expect(() =>
      renderToString(
        <Toast.Provider>
          <Toast.Viewport />
        </Toast.Provider>,
      ),
    ).not.toThrow();
  });

  test("deduplicates IDs, updates content, and restarts explicit timeouts", () => {
    vi.useFakeTimers();
    const { manager } = setup({ timeout: 5000 });
    const onClose = vi.fn();
    act(() => manager.add({ id: "upload", title: "Uploading", onClose }));
    act(() => vi.advanceTimersByTime(4000));
    act(() => manager.add({ id: "upload", title: "Uploaded", type: "success" }));
    expect(screen.queryByText("Uploading")).not.toBeInTheDocument();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    act(() => manager.update("upload", { description: "Ready", timeout: 2000 }));
    act(() => vi.advanceTimersByTime(1999));
    expect(onClose).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("provides urgent announcements separately from polite messages", () => {
    const { manager } = setup({ timeout: 0 });
    act(() =>
      manager.add({
        title: "Connection lost",
        description: "Reconnect to save.",
        priority: "high",
        type: "error",
      }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Connection lostReconnect to save.");
    expect(
      screen.getByText("Connection lost", { selector: ".kb-toast-title" }).closest(".kb-toast"),
    ).toHaveAttribute("data-tone", "danger");
  });

  test("dismisses using named close controls and calls callbacks once", () => {
    const { manager } = setup({ timeout: 0 });
    const onClose = vi.fn();
    act(() => manager.add({ title: "Saved", onClose }));
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => manager.close());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("preserves action handlers and does not dismiss implicitly", () => {
    const { manager } = setup({ timeout: 0 });
    const onClick = vi.fn();
    const onClose = vi.fn();
    act(() =>
      manager.add({ title: "Archived", actionProps: { children: "Undo", onClick }, onClose }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  test("supports custom composition, classes, localized close text and root ref", () => {
    const manager = createToastManager();
    const ref = createRef<HTMLDivElement>();
    render(
      <Toast.Provider toastManager={manager} timeout={0}>
        <Toast.Viewport
          placement="inline"
          renderToast={(toast) => (
            <Toast key={toast.id} ref={ref} toast={toast} className="custom" data-testid="toast">
              <Toast.Content>
                <Toast.Title>{toast.title}</Toast.Title>
                <Toast.Description>Custom details</Toast.Description>
              </Toast.Content>
              <Toast.Close aria-label="Fermer">Fermer</Toast.Close>
            </Toast>
          )}
        />
      </Toast.Provider>,
    );
    act(() => manager.add({ title: "Saved" }));
    expect(ref.current).toBe(screen.getByTestId("toast"));
    expect(ref.current).toHaveClass("kb-toast", "custom");
    expect(screen.getByRole("dialog", { name: "Saved" })).toHaveAccessibleDescription(
      "Custom details",
    );
    expect(screen.getByRole("button", { name: "Fermer" })).toBeInTheDocument();
  });

  test("portals to a caller-owned theme host", () => {
    const host = document.createElement("div");
    host.dataset.theme = "dark";
    document.body.append(host);
    const manager = createToastManager();
    const view = render(
      <Toast.Provider toastManager={manager}>
        <Toast.Viewport container={host} />
      </Toast.Provider>,
    );
    act(() => manager.add({ title: "Saved" }));
    expect(within(host).getByRole("dialog", { name: "Saved" })).toBeInTheDocument();
    expect(view.container.querySelector(".kb-toast-viewport")).toBeNull();
    view.unmount();
    host.remove();
  });

  test("promise transitions retain identity and return resolved values", async () => {
    const { manager } = setup({ timeout: 0 });
    let resolve!: (value: string) => void;
    const promise = new Promise<string>((done) => {
      resolve = done;
    });
    let result!: Promise<string>;
    act(() => {
      result = manager.promise(promise, {
        loading: "Saving",
        success: (value) => `Saved ${value}`,
        error: "Failed",
      });
    });
    const root = screen.getByText("Saving").closest(".kb-toast");
    await act(async () => {
      resolve("project");
      await result;
    });
    expect(await result).toBe("project");
    expect(screen.getByText("Saved project").closest(".kb-toast")).toBe(root);
    expect(root).toHaveAttribute("data-tone", "success");
  });

  test("description-only and shorthand promise messages still have accessible names", async () => {
    const { manager } = setup({ timeout: 0 });
    act(() => manager.add({ description: "Background sync complete" }));
    expect(screen.getByRole("dialog", { name: "Background sync complete" })).toBeInTheDocument();
    await act(async () => {
      await manager.promise(Promise.resolve("project"), {
        loading: "Saving",
        success: "Saved",
        error: "Failed",
      });
    });
    expect(screen.getByRole("dialog", { name: "Saved" })).toBeInTheDocument();
  });

  test("promise rejection renders error and preserves rejection for callers", async () => {
    const { manager } = setup({ timeout: 0 });
    const error = new Error("Offline");
    await act(async () => {
      await expect(
        manager.promise(Promise.reject(error), {
          loading: "Saving",
          success: "Saved",
          error: "Save failed",
        }),
      ).rejects.toBe(error);
    });
    expect(screen.getByText("Save failed").closest(".kb-toast")).toHaveAttribute(
      "data-tone",
      "danger",
    );
  });

  test("hook stays scoped to its provider", () => {
    function Trigger() {
      const manager = useToastManager<{ project: string }>();
      return (
        <button
          type="button"
          onClick={() => manager.add({ title: "Local", data: { project: "kbui" } })}
        >
          Notify
        </button>
      );
    }
    render(
      <>
        <Toast.Provider timeout={0}>
          <Trigger />
          <Toast.Viewport placement="inline" aria-label="First" />
        </Toast.Provider>
        <Toast.Provider>
          <Toast.Viewport placement="inline" aria-label="Second" />
        </Toast.Provider>
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Notify" }));
    expect(
      within(screen.getByRole("region", { name: "First" })).getByText("Local"),
    ).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Second" })).queryByText("Local")).toBeNull();
  });

  test("renders each message as a floating overlay surface host", () => {
    const { manager } = setup({ timeout: 0 });
    act(() => manager.add({ title: "Synced" }));
    const toast = screen.getByRole("dialog");
    expect(toast).toHaveAttribute("data-kb-surface", "floating");
    expect(toast).toHaveAttribute("data-kb-overlay-surface");
  });

  describe("swipe to dismiss", () => {
    function sendPointer(
      target: Element | Window,
      type: string,
      init: { pointerId: number; clientX: number; clientY: number },
      timeStamp: number,
    ) {
      const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: init.clientX,
        clientY: init.clientY,
      });
      Object.defineProperties(event, {
        pointerId: { value: init.pointerId },
        isPrimary: { value: true },
        pointerType: { value: "touch" },
        timeStamp: { value: timeStamp },
      });
      fireEvent(target, event);
    }

    type Point = readonly [x: number, y: number, t: number];
    function drag(target: Element, id: number, [x0, y0, t0]: Point, ...moves: Point[]) {
      sendPointer(target, "pointerdown", { pointerId: id, clientX: x0, clientY: y0 }, t0);
      let last: Point = [x0, y0, t0];
      for (const point of moves) {
        const [x, y, t] = point;
        sendPointer(window, "pointermove", { pointerId: id, clientX: x, clientY: y }, t);
        last = point;
      }
      const [x, y, t] = last;
      sendPointer(window, "pointerup", { pointerId: id, clientX: x, clientY: y }, t + 10);
    }

    function swipeable(props: { swipeDirection?: "left" | "right" } = {}) {
      const manager = createToastManager();
      const onClose = vi.fn();
      const view = render(
        <Toast.Provider toastManager={manager} timeout={0}>
          <Toast.Viewport
            placement="inline"
            renderToast={(toast) => <Toast key={toast.id} toast={toast} {...props} />}
          />
        </Toast.Provider>,
      );
      act(() => manager.add({ title: "Uploaded", onClose }));
      const toast = screen.getByRole("dialog");
      vi.spyOn(toast, "getBoundingClientRect").mockReturnValue(
        DOMRect.fromRect({ x: 0, y: 0, width: 320, height: 64 }),
      );
      return { toast, onClose, manager, view };
    }

    test("a short slow drag springs back without dismissing", () => {
      vi.useFakeTimers();
      const { toast, onClose } = swipeable();
      sendPointer(toast, "pointerdown", { pointerId: 1, clientX: 40, clientY: 20 }, 0);
      sendPointer(window, "pointermove", { pointerId: 1, clientX: 70, clientY: 22 }, 200);
      expect(toast).toHaveAttribute("data-kb-swiping");
      expect(toast.style.getPropertyValue("--_kb-swipe-x")).toBe("30.0px");
      sendPointer(window, "pointerup", { pointerId: 1, clientX: 70, clientY: 22 }, 400);
      act(() => vi.advanceTimersByTime(1000));
      expect(toast).not.toHaveAttribute("data-kb-swiping");
      expect(toast.style.getPropertyValue("--_kb-swipe-x")).toBe("");
      expect(onClose).not.toHaveBeenCalled();
    });

    test("catching a message mid snap-back continues from where it is", () => {
      vi.useFakeTimers();
      const { toast, onClose } = swipeable();
      sendPointer(toast, "pointerdown", { pointerId: 11, clientX: 40, clientY: 20 }, 0);
      sendPointer(window, "pointermove", { pointerId: 11, clientX: 70, clientY: 20 }, 200);
      sendPointer(window, "pointerup", { pointerId: 11, clientX: 70, clientY: 20 }, 400);
      const caught = Number.parseFloat(toast.style.getPropertyValue("--_kb-swipe-x"));
      expect(caught).toBeGreaterThan(0);

      sendPointer(toast, "pointerdown", { pointerId: 12, clientX: 100, clientY: 20 }, 500);
      expect(toast).toHaveAttribute("data-kb-swiping");
      expect(Number.parseFloat(toast.style.getPropertyValue("--_kb-swipe-x"))).toBe(caught);
      sendPointer(window, "pointermove", { pointerId: 12, clientX: 112, clientY: 20 }, 700);
      expect(Number.parseFloat(toast.style.getPropertyValue("--_kb-swipe-x"))).toBeCloseTo(
        caught + 12,
        0,
      );

      // Letting go without a flick resumes the spring to rest.
      sendPointer(window, "pointerup", { pointerId: 12, clientX: 112, clientY: 20 }, 900);
      act(() => vi.advanceTimersByTime(1000));
      expect(toast).not.toHaveAttribute("data-kb-swiping");
      expect(toast.style.getPropertyValue("--_kb-swipe-x")).toBe("");
      expect(onClose).not.toHaveBeenCalled();
    });

    test("a tap during snap-back lets the spring finish", () => {
      vi.useFakeTimers();
      const { toast } = swipeable();
      sendPointer(toast, "pointerdown", { pointerId: 13, clientX: 40, clientY: 20 }, 0);
      sendPointer(window, "pointermove", { pointerId: 13, clientX: 80, clientY: 20 }, 200);
      sendPointer(window, "pointerup", { pointerId: 13, clientX: 80, clientY: 20 }, 400);
      sendPointer(toast, "pointerdown", { pointerId: 14, clientX: 100, clientY: 20 }, 450);
      sendPointer(window, "pointerup", { pointerId: 14, clientX: 100, clientY: 20 }, 460);
      act(() => vi.advanceTimersByTime(1000));
      expect(toast).not.toHaveAttribute("data-kb-swiping");
      expect(toast.style.getPropertyValue("--_kb-swipe-x")).toBe("");
    });

    test("a fast flick projects past the threshold and dismisses in its direction", () => {
      const { toast, onClose } = swipeable();
      drag(toast, 2, [40, 20, 0], [55, 20, 16], [70, 21, 32], [90, 21, 48]);
      expect(toast).toHaveAttribute("data-kb-swipe-out", "right");
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    test("a long slow drag past half the width dismisses", () => {
      const { toast, onClose } = swipeable();
      drag(toast, 3, [200, 20, 0], [120, 20, 400], [20, 20, 900]);
      expect(toast).toHaveAttribute("data-kb-swipe-out", "left");
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    test("rubber-bands and never dismisses toward a disallowed side", () => {
      const { toast, onClose } = swipeable({ swipeDirection: "right" });
      sendPointer(toast, "pointerdown", { pointerId: 4, clientX: 300, clientY: 20 }, 0);
      sendPointer(window, "pointermove", { pointerId: 4, clientX: 100, clientY: 20 }, 300);
      const offset = Number.parseFloat(toast.style.getPropertyValue("--_kb-swipe-x"));
      expect(offset).toBeLessThan(0);
      expect(offset).toBeGreaterThan(-200);
      sendPointer(window, "pointerup", { pointerId: 4, clientX: 100, clientY: 20 }, 310);
      expect(onClose).not.toHaveBeenCalled();
      expect(toast).not.toHaveAttribute("data-kb-swipe-out");
    });

    test("leaves vertical drags to page scrolling", () => {
      const { toast, onClose } = swipeable();
      drag(toast, 5, [40, 10, 0], [42, 60, 30], [44, 160, 60]);
      expect(toast).not.toHaveAttribute("data-kb-swiping");
      expect(onClose).not.toHaveBeenCalled();
    });

    test("drags that start on a control keep the control's click", () => {
      const { toast, onClose } = swipeable();
      const close = within(toast).getByRole("button", { name: "Dismiss notification" });
      sendPointer(close, "pointerdown", { pointerId: 6, clientX: 300, clientY: 20 }, 0);
      sendPointer(window, "pointermove", { pointerId: 6, clientX: 120, clientY: 20 }, 40);
      expect(toast).not.toHaveAttribute("data-kb-swiping");
      sendPointer(window, "pointerup", { pointerId: 6, clientX: 120, clientY: 20 }, 50);
      expect(onClose).not.toHaveBeenCalled();
    });

    test("a drag clears any text selection so the message moves instead of highlighting", () => {
      const { toast } = swipeable();
      const title = within(toast).getByText("Uploaded");
      const range = document.createRange();
      range.selectNodeContents(title);
      window.getSelection()?.addRange(range);
      sendPointer(title, "pointerdown", { pointerId: 8, clientX: 40, clientY: 20 }, 0);
      sendPointer(window, "pointermove", { pointerId: 8, clientX: 90, clientY: 20 }, 40);
      expect(window.getSelection()?.rangeCount).toBe(0);
      sendPointer(window, "pointerup", { pointerId: 8, clientX: 90, clientY: 20 }, 300);
    });

    test("a message that closes mid-drag finishes its own exit without a second dismissal", () => {
      const { toast, onClose, manager } = swipeable();
      sendPointer(toast, "pointerdown", { pointerId: 9, clientX: 40, clientY: 20 }, 0);
      sendPointer(window, "pointermove", { pointerId: 9, clientX: 120, clientY: 20 }, 40);
      act(() => manager.close());
      expect(onClose).toHaveBeenCalledTimes(1);
      sendPointer(window, "pointermove", { pointerId: 9, clientX: 260, clientY: 20 }, 60);
      sendPointer(window, "pointerup", { pointerId: 9, clientX: 260, clientY: 20 }, 70);
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(toast).not.toHaveAttribute("data-kb-swiping");
      expect(toast).not.toHaveAttribute("data-kb-swipe-out");
    });

    test("unmounting mid-drag removes window listeners", () => {
      const { toast, view, onClose } = swipeable();
      sendPointer(toast, "pointerdown", { pointerId: 10, clientX: 40, clientY: 20 }, 0);
      sendPointer(window, "pointermove", { pointerId: 10, clientX: 90, clientY: 20 }, 40);
      view.unmount();
      sendPointer(window, "pointermove", { pointerId: 10, clientX: 260, clientY: 20 }, 60);
      sendPointer(window, "pointerup", { pointerId: 10, clientX: 260, clientY: 20 }, 70);
      expect(onClose).not.toHaveBeenCalled();
      expect(toast).not.toHaveAttribute("data-kb-swiping");
    });

    test("reduced motion leaves dismissal to the close control", () => {
      vi.stubGlobal(
        "matchMedia",
        vi.fn((query: string) => ({
          matches: query.includes("reduce"),
          media: query,
          addEventListener() {},
          removeEventListener() {},
        })),
      );
      try {
        const { toast, onClose } = swipeable();
        drag(toast, 7, [40, 20, 0], [90, 20, 16], [250, 20, 32]);
        expect(toast).not.toHaveAttribute("data-kb-swiping");
        expect(onClose).not.toHaveBeenCalled();
      } finally {
        vi.unstubAllGlobals();
      }
    });
  });

  test("cleans subscriptions and timers on unmount under StrictMode", () => {
    vi.useFakeTimers();
    const manager = createToastManager();
    const onClose = vi.fn();
    const view = render(
      <StrictMode>
        <Toast.Provider toastManager={manager}>
          <Toast.Viewport placement="inline" />
        </Toast.Provider>
      </StrictMode>,
    );
    act(() => manager.add({ title: "Saved", onClose }));
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    view.unmount();
    act(() => vi.advanceTimersByTime(10000));
    expect(onClose).not.toHaveBeenCalled();
    expect(() => manager.add({ title: "After unmount" })).not.toThrow();
  });
});
