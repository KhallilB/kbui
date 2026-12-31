import { afterEach, describe, expect, mock, test } from "bun:test";
import type { Check, ReceiptUpdate } from "@kb.ui/chat-core";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { ReviewCard } from "./ReviewCard";

if (typeof globalThis.document === "undefined") {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" });
  const win = dom.window;
  for (const [k, v] of Object.entries({
    window: win,
    document: win.document,
    navigator: win.navigator,
    HTMLElement: win.HTMLElement,
    SVGElement: win.SVGElement,
    Node: win.Node,
    Element: win.Element,
    Event: win.Event,
    MouseEvent: win.MouseEvent,
    KeyboardEvent: win.KeyboardEvent,
    MutationObserver: win.MutationObserver,
    getComputedStyle: win.getComputedStyle.bind(win),
  })) {
    Object.defineProperty(globalThis, k, { value: v, configurable: true });
  }
}
if (typeof globalThis.requestAnimationFrame !== "function") {
  const raf = (cb: FrameRequestCallback) => Number(setTimeout(() => cb(Date.now()), 0));
  const caf = (id: number) => clearTimeout(id);
  const win = globalThis.window as unknown as {
    requestAnimationFrame?: typeof raf;
    cancelAnimationFrame?: typeof caf;
  };
  if (win) {
    win.requestAnimationFrame = raf;
    win.cancelAnimationFrame = caf;
  }
  Object.defineProperty(globalThis, "requestAnimationFrame", { value: raf, configurable: true });
  Object.defineProperty(globalThis, "cancelAnimationFrame", { value: caf, configurable: true });
}
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => cleanup());

const freshChecks: readonly Check<string>[] = [
  {
    id: "build",
    name: "Build",
    source: "ci",
    outcome: "passed",
    coveredRevision: "r12",
    checkedAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "tests",
    name: "Tests",
    source: "ci",
    outcome: "passed",
    coveredRevision: "r12",
    checkedAt: "2026-01-01T00:00:00Z",
  },
];

const visibleText = (root: Element | null): string => {
  if (!root) return "";
  let out = "";
  for (const node of root.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) out += node.textContent ?? "";
    else if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      if (el.getAttribute("aria-hidden") !== "true") out += visibleText(el);
    }
  }
  return out;
};

describe("ReviewCard", () => {
  test("AC-001: renders standalone, delegates drift/actions to chat-core, and honors per-action disabled/reason while keeping stale proposals Comparable and Rejectable", () => {
    const onApprove = mock(() => {});
    const onReject = mock(() => {});
    const onRecheck = mock(() => {});
    const onCompare = mock(() => {});

    const view = render(
      <ReviewCard
        title="Tighten worker timeout"
        subject="worker.ts"
        baseRevision="r12"
        currentRevision="r13"
        revisions={["r11", "r12", "r13"]}
        checks={freshChecks}
        onApprove={onApprove}
        onReject={onReject}
        onRecheck={onRecheck}
        onCompare={onCompare}
        actionStates={{ recheck: { disabled: true, reason: "Runner busy" } }}
      />,
    );

    const card = view.container.querySelector<HTMLElement>(".kb-chat-review");
    expect(card?.getAttribute("data-drift")).toBe("drifted");
    expect(card?.getAttribute("data-freshness")).toBe("stale");
    expect(card?.getAttribute("data-outcome")).toBe("passed");
    expect(card?.textContent).toContain("Checks passed on revision r12.");
    expect(card?.textContent).toContain("You’re looking at r13.");
    expect(card?.textContent).toContain("Apply is off: nothing has checked revision r13.");

    const buttons = [
      ...view.container.querySelectorAll<HTMLButtonElement>(".kb-chat-actions button"),
    ];
    expect(buttons.map((b) => b.textContent)).toEqual(["Reject", "Apply", "Recheck", "Compare"]);
    expect(buttons[0]?.getAttribute("aria-disabled")).toBe("false");
    expect(buttons[1]?.getAttribute("aria-disabled")).toBe("true");
    expect(buttons[2]?.getAttribute("aria-disabled")).toBe("true");
    expect(buttons[2]?.getAttribute("title")).toBe("Runner busy");
    expect(buttons[3]?.getAttribute("aria-disabled")).toBe("false");
    expect(buttons[3]?.getAttribute("data-variant")).toBe("primary");

    fireEvent.click(buttons[3] as HTMLButtonElement);
    fireEvent.click(buttons[0] as HTMLButtonElement);
    expect(onCompare).toHaveBeenCalledTimes(1);
    expect(onReject).toHaveBeenCalledTimes(1);
  });

  test("AC-002: Approval != Applied — void callback stays unconfirmed, received shows Decision received, only applied receipt shows Applied", async () => {
    let nextResult: ReceiptUpdate<string> | undefined;
    const onApprove = mock(() => nextResult);

    const view = render(
      <ReviewCard
        title="Tighten worker timeout"
        baseRevision="r12"
        currentRevision="r12"
        nextRevision="r13"
        appName="Workspace"
        checks={freshChecks}
        onApprove={onApprove}
        onReject={() => {}}
      />,
    );

    const card = view.container.querySelector<HTMLElement>(".kb-chat-review");
    expect(card?.getAttribute("data-drift")).toBe("current");
    expect(card?.textContent).toContain("Saves as revision r13.");

    // Void callback NEVER synthesizes applied.
    nextResult = undefined;
    await act(async () => {
      fireEvent.click(view.getByRole("button", { name: "Apply" }));
    });
    expect(card?.getAttribute("data-receipt")).toBe("unconfirmed");
    expect(card?.textContent).toContain("Sending your decision");
    expect(card?.textContent).not.toContain("Applied as");

    // Host ack ("received") shows Decision received, still NOT Applied.
    view.rerender(
      <ReviewCard
        title="Tighten worker timeout"
        baseRevision="r12"
        currentRevision="r12"
        appName="Workspace"
        checks={freshChecks}
        receipt="received"
        onApprove={onApprove}
        onReject={() => {}}
      />,
    );
    expect(card?.getAttribute("data-receipt")).toBe("received");
    expect(card?.textContent).toContain("Decision received");
    expect(card?.textContent).toContain("Waiting for Workspace to save it.");

    // Overdue offers only Check status.
    const onCheckStatus = mock(() => {});
    view.rerender(
      <ReviewCard
        title="Tighten worker timeout"
        baseRevision="r12"
        currentRevision="r12"
        appName="Workspace"
        checks={freshChecks}
        receipt="received"
        overdue
        onCheckStatus={onCheckStatus}
        onApprove={onApprove}
      />,
    );
    expect(card?.getAttribute("data-overdue")).toBe("true");
    expect(card?.textContent).toContain("Workspace hasn’t said if it saved.");
    fireEvent.click(view.getByRole("button", { name: "Check status" }));
    expect(onCheckStatus).toHaveBeenCalledTimes(1);

    // Only execution receipt "applied" shows Applied.
    view.rerender(
      <ReviewCard
        title="Tighten worker timeout"
        baseRevision="r12"
        currentRevision="r13"
        appliedRevision="r13"
        appName="Workspace"
        checks={freshChecks}
        receipt="applied"
        onApprove={onApprove}
      />,
    );
    expect(card?.getAttribute("data-receipt")).toBe("applied");
    expect(card?.textContent).toContain("Applied as revision r13.");
    expect(card?.textContent).toContain("The checks behind it covered revision r12.");

    // Controlled reset to null clears any prior local unconfirmed receipt.
    view.rerender(
      <ReviewCard
        title="Tighten worker timeout"
        baseRevision="r13"
        currentRevision="r13"
        appName="Workspace"
        checks={[{ ...freshChecks[0]!, coveredRevision: "r13" }]}
        receipt={null}
        onApprove={onApprove}
      />,
    );
    expect(card?.getAttribute("data-receipt")).toBeNull();
  });

  test("preserves drifted status when onApprove is omitted and transitions to failed on synchronous throw", () => {
    const readOnly = render(
      <ReviewCard
        title="Read-only drifted review"
        baseRevision="r12"
        currentRevision="r13"
        checks={freshChecks}
        onCompare={() => {}}
      />,
    );
    expect(visibleText(readOnly.container)).toContain("You’re looking at r13.");
    expect(visibleText(readOnly.container)).not.toContain("That’s the one you’re looking at.");

    const throwing = render(
      <ReviewCard
        title="Sync failure review"
        baseRevision="r12"
        currentRevision="r12"
        checks={freshChecks}
        onApprove={() => {
          throw new Error("boom");
        }}
      />,
    );
    fireEvent.click(throwing.getByRole("button", { name: "Apply" }));
    const card = throwing.container.querySelector<HTMLElement>(".kb-chat-review");
    expect(card?.getAttribute("data-receipt")).toBe("failed");
    expect(card?.textContent).toContain("boom");
  });

  test("covers parts.md wording for no-checks, empty checks, unknown revisions, conflict, failed, and superseded", () => {
    // Drift-only (checks omitted): never claims checks ran.
    const view = render(
      <ReviewCard
        title="Edit config"
        baseRevision="r12"
        currentRevision="r13"
        onApprove={() => {}}
        onCompare={() => {}}
      />,
    );
    const card = view.container.querySelector<HTMLElement>(".kb-chat-review");
    expect(card?.textContent).toContain("Made from revision r12.");
    expect(card?.textContent).toContain("Apply is off: this was made from an older revision.");
    expect(card?.textContent).not.toContain("Checked on");

    // Explicit empty checks -> unproven.
    view.rerender(
      <ReviewCard
        title="Edit config"
        baseRevision="r12"
        currentRevision="r12"
        checks={[]}
        onApprove={() => {}}
        onRecheck={() => {}}
      />,
    );
    expect(card?.textContent).toContain("Some checks haven’t covered revision r12.");

    // Unknown base wins over unknown current.
    view.rerender(
      <ReviewCard
        title="Edit config"
        baseRevision={null}
        currentRevision={null}
        checks={freshChecks}
        onApprove={() => {}}
      />,
    );
    expect(card?.getAttribute("data-drift")).toBe("unknown");
    expect(card?.textContent).toContain("This was made from an unknown revision.");
    expect(card?.textContent).toContain("Apply is off: it isn’t known what this was made from.");

    // Conflict shows conflict details and returns action row.
    view.rerender(
      <ReviewCard
        title="Edit config"
        baseRevision="r12"
        currentRevision="r13"
        checks={freshChecks}
        receipt="conflict"
        conflict={{ what: "Timeout", yours: "8s", now: "12s" }}
        onApprove={() => {}}
        onCompare={() => {}}
      />,
    );
    expect(card?.textContent).toContain("Not applied. Revision r13 got there first.");
    expect(card?.textContent).toContain("Nothing was overwritten.");
    expect(card?.textContent).toContain("Yours 8s");
    expect(card?.textContent).toContain("Now 12s");

    // Superseded shows Replaced receipt.
    view.rerender(
      <ReviewCard
        title="Edit config"
        baseRevision="r12"
        currentRevision="r13"
        checks={freshChecks}
        receipt="superseded"
      />,
    );
    expect(card?.textContent).toContain("A newer proposal replaced this one.");
    expect(card?.textContent).toContain("Replaced");
  });

  test("AC-001 (KBW-051): moving revision while Apply has focus turns it off at once, keeps focus, says why, and ignores activation", () => {
    const onApprove = mock(() => ({ status: "applied" as const, actualRevision: "r13" }));
    const view = render(
      <ReviewCard
        title="Tighten worker timeout"
        baseRevision="r12"
        currentRevision="r12"
        nextRevision="r13"
        revisions={["r11", "r12", "r13"]}
        checks={freshChecks}
        onApprove={onApprove}
        onReject={() => {}}
        onRecheck={() => {}}
        onCompare={() => {}}
      />,
    );

    const applyBtn = view.getByRole("button", { name: "Apply" }) as HTMLButtonElement;
    applyBtn.focus();
    expect(document.activeElement).toBe(applyBtn);
    expect(applyBtn.getAttribute("aria-disabled")).toBe("false");

    view.rerender(
      <ReviewCard
        title="Tighten worker timeout"
        baseRevision="r12"
        currentRevision="r13"
        nextRevision="r14"
        revisions={["r11", "r12", "r13"]}
        checks={freshChecks}
        onApprove={onApprove}
        onReject={() => {}}
        onRecheck={() => {}}
        onCompare={() => {}}
      />,
    );

    expect(document.activeElement).toBe(applyBtn);
    expect(applyBtn.getAttribute("aria-disabled")).toBe("true");
    const describedBy = applyBtn.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    const reasonEl = describedBy ? document.getElementById(describedBy) : null;
    expect(reasonEl?.textContent).toBe("Apply is off: nothing has checked revision r13.");

    // Swapped callout holds all versions in one grid cell to keep card height fixed.
    const swaps = view.container.querySelectorAll(".kb-chat-swap");
    expect(swaps.length).toBeGreaterThanOrEqual(3);
    expect(view.container.querySelectorAll("[data-regroup]").length).toBe(4);

    fireEvent.click(applyBtn);
    fireEvent.keyDown(applyBtn, { key: "Enter" });
    fireEvent.keyDown(applyBtn, { key: " " });
    expect(onApprove).not.toHaveBeenCalled();
    const card = view.container.querySelector<HTMLElement>(".kb-chat-review");
    expect(card?.getAttribute("data-receipt")).toBeNull();
  });

  test("refreshes cached regroup positions on container resize before animating drift", () => {
    const callbacks = new Set<() => void>();
    const prevRO = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
    const prevCS = Object.getOwnPropertyDescriptor(globalThis, "getComputedStyle");
    class StubRO {
      private cb: () => void;
      constructor(cb: () => void) {
        this.cb = cb;
      }
      observe() {
        callbacks.add(this.cb);
      }
      disconnect() {
        callbacks.delete(this.cb);
      }
    }
    Object.defineProperty(globalThis, "ResizeObserver", {
      value: StubRO,
      configurable: true,
      writable: true,
    });
    const baseCS = globalThis.getComputedStyle;
    Object.defineProperty(globalThis, "getComputedStyle", {
      value: (el: Element) => {
        const cs = baseCS(el);
        return new Proxy(cs, {
          get(target, prop) {
            if (prop === "getPropertyValue") {
              return (name: string) => {
                if (name === "--kb-chat-regroup-duration") return "360ms";
                if (name === "--kb-chat-regroup-travel") return "1";
                if (name === "--kb-chat-fade-duration") return "100ms";
                if (name === "--kb-chat-beat-duration") return "80ms";
                return target.getPropertyValue(name);
              };
            }
            return Reflect.get(target, prop);
          },
        });
      },
      configurable: true,
    });

    try {
      const view = render(
        <ReviewCard
          title="Resize before drift"
          baseRevision="r12"
          currentRevision="r12"
          revisions={["r11", "r12", "r13"]}
          checks={freshChecks}
          onApprove={() => {}}
          onReject={() => {}}
          onRecheck={() => {}}
          onCompare={() => {}}
        />,
      );

      const wrap = view.container.querySelector<HTMLElement>('[data-regroup="approve"]');
      expect(wrap).not.toBeNull();
      let left = 400;
      Object.defineProperty(wrap as HTMLElement, "offsetLeft", {
        get: () => left,
        configurable: true,
      });
      const frames: unknown[] = [];
      (wrap as HTMLElement).animate = ((kf: unknown) => {
        frames.push(kf);
        return { cancel() {}, finished: Promise.resolve() } as unknown as Animation;
      }) as HTMLElement["animate"];

      // Initial capture at 400, then resize container to 220 and fire ResizeObserver.
      act(() => {
        for (const cb of callbacks) cb();
      });
      left = 220;
      act(() => {
        for (const cb of callbacks) cb();
      });

      // Drift moves Apply to 100: FLIP origin must be post-resize 220 (dx = 120), not stale 400.
      left = 100;
      view.rerender(
        <ReviewCard
          title="Resize before drift"
          baseRevision="r12"
          currentRevision="r13"
          revisions={["r11", "r12", "r13"]}
          checks={freshChecks}
          onApprove={() => {}}
          onReject={() => {}}
          onRecheck={() => {}}
          onCompare={() => {}}
        />,
      );

      expect(frames).toContainEqual({ transform: ["translate(120px, 0px)", "none"] });
    } finally {
      if (prevRO) Object.defineProperty(globalThis, "ResizeObserver", prevRO);
      else Reflect.deleteProperty(globalThis, "ResizeObserver");
      if (prevCS) Object.defineProperty(globalThis, "getComputedStyle", prevCS);
    }
  });

  test("AC-003/AC-005 (KBW-052): received/applied/rejected/superseded replace buttons, conflict/failed restore them, and overdue offers only Check status", () => {
    const baseProps = {
      title: "Tighten worker timeout",
      baseRevision: "r12",
      currentRevision: "r12",
      revisions: ["r11", "r12", "r13"],
      checks: freshChecks,
      appName: "Workspace",
      onApprove: () => {},
      onReject: () => {},
      onCompare: () => {},
      onCheckStatus: () => {},
    };
    const decideButtons = (container: HTMLElement) =>
      [...container.querySelectorAll<HTMLButtonElement>(".kb-chat-decide button")].map(
        (b) => b.textContent,
      );

    const view = render(<ReviewCard {...baseProps} receipt="received" />);
    const card = view.container.querySelector<HTMLElement>(".kb-chat-review");
    expect(decideButtons(view.container)).toEqual([]);
    expect(card?.getAttribute("data-receipt")).toBe("received");
    expect(visibleText(card)).toContain("Decision received");

    view.rerender(<ReviewCard {...baseProps} receipt="received" overdue />);
    expect(card?.getAttribute("data-overdue")).toBe("true");
    expect(visibleText(card)).toContain("It may have saved. Check before you try again.");
    expect(decideButtons(view.container)).toEqual(["Check status"]);

    view.rerender(<ReviewCard {...baseProps} receipt="applied" appliedRevision="r13" />);
    expect(decideButtons(view.container)).toEqual([]);
    expect(visibleText(card)).toContain("Applied");

    view.rerender(<ReviewCard {...baseProps} receipt="rejected" />);
    expect(decideButtons(view.container)).toEqual([]);
    expect(visibleText(card)).toContain("Rejected");

    view.rerender(
      <ReviewCard
        {...baseProps}
        currentRevision="r13"
        receipt="conflict"
        conflict={{ what: "Timeout", yours: "8s", now: "12s" }}
      />,
    );
    expect(decideButtons(view.container)).toEqual(["Reject", "Apply", "Compare"]);
    expect(visibleText(card)).toContain("Not applied. Revision r13 got there first.");

    view.rerender(<ReviewCard {...baseProps} receipt="failed" failureReason="Storage locked." />);
    expect(visibleText(card)).toContain("Not applied. Workspace couldn’t save it.");
    expect(visibleText(card)).toContain("Storage locked.");
    expect(decideButtons(view.container)).toEqual(["Reject", "Apply"]);

    view.rerender(<ReviewCard {...baseProps} receipt="superseded" />);
    expect(visibleText(card)).toContain("A newer proposal replaced this one.");
    expect(visibleText(card)).toContain("Replaced");
    expect(decideButtons(view.container)).toEqual([]);
  });
});
