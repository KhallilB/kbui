import { afterEach, describe, expect, mock, test } from "bun:test";
import type { PendingDecision, ReturnSnapshot, ReturnUpdate } from "@kb.ui/chat-core";
import { cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { ReturnHeader, type ReturnSeenEvent } from "./ReturnHeader";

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
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  cleanup();
});

function makeDecision<R extends string | number = string>(
  overrides: Partial<PendingDecision<R>> = {},
): PendingDecision<R> {
  return {
    reviewId: "rev-1",
    label: "Approve schema change",
    blocking: false,
    revision: "r1" as R,
    viewed: false,
    explicitlyReviewed: false,
    authorized: false,
    ...overrides,
  };
}

function makeUpdate(overrides: Partial<ReturnUpdate> = {}): ReturnUpdate {
  return {
    id: "u1",
    reviewId: "rev-1",
    summary: "A teammate pushed a fix for the empty state",
    material: true,
    recordedAt: "2026-12-29T00:00:00Z",
    ...overrides,
  };
}

describe("ReturnHeader", () => {
  test("renders nothing and does not advance seen when no material change occurred", () => {
    const snapshot: ReturnSnapshot<string> = {
      revision: "r1",
      pendingDecisions: [makeDecision()],
      updates: [makeUpdate()],
    };
    const onAdvanceSeen = mock((_event: ReturnSeenEvent<string>) => {});

    const { container } = render(
      <ReturnHeader lastSeen={snapshot} current={snapshot} onAdvanceSeen={onAdvanceSeen} />,
    );

    expect(container.innerHTML).toBe("");
    expect(onAdvanceSeen).not.toHaveBeenCalled();
  });

  test("on first visit (lastSeen null), omits away-change claims and uses Waiting on you", () => {
    const nonBlocking = makeDecision({ reviewId: "rev-nb", blocking: false });
    const blocking = makeDecision({ reviewId: "rev-b", blocking: true });
    const current: ReturnSnapshot<string> = {
      revision: "r2",
      pendingDecisions: [nonBlocking, blocking],
      updates: [makeUpdate({ summary: "Should never appear on first visit" })],
    };
    const onShowReview = mock((_decision: PendingDecision<string>) => {});
    const onDismiss = mock(() => {});

    const view = render(
      <ReturnHeader
        lastSeen={null}
        current={current}
        changeSummary="Away claim that must be omitted"
        onShowReview={onShowReview}
        onDismiss={onDismiss}
      />,
    );

    const region = view.getByRole("region", { name: "Waiting on you" });
    expect(region.className).toContain("kb-chat-return");
    expect(region.textContent).toContain("A review needs you.");
    expect(region.textContent).not.toContain("Should never appear on first visit");
    expect(region.textContent).not.toContain("Away claim that must be omitted");
    expect(region.textContent).not.toContain("Your review needs another look.");

    const showButton = view.getByRole("button", { name: "Show me" });
    expect(showButton.getAttribute("data-variant")).toBe("secondary");
    expect(showButton.getAttribute("data-size")).toBe("sm");
    fireEvent.click(showButton);
    expect(onShowReview).toHaveBeenCalledTimes(1);
    expect(onShowReview.mock.calls[0]?.[0]).toEqual(blocking);

    const dismissButton = view.getByRole("button", { name: "Dismiss" });
    expect(dismissButton.getAttribute("data-variant")).toBe("ghost");
    expect(dismissButton.getAttribute("data-size")).toBe("icon");
    const dismissIcon = dismissButton.querySelector("svg.kb-chat-icon");
    expect(dismissIcon?.getAttribute("fill")).toBe("none");
    expect(dismissIcon?.getAttribute("stroke")).toBe("currentColor");
    expect(dismissIcon?.getAttribute("stroke-width")).toBe("1.6");
    expect(dismissIcon?.getAttribute("stroke-linecap")).toBe("round");
    fireEvent.click(dismissButton);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  test("on returning visit, shows host change summary, pending prompt, and callback-driven buttons", () => {
    const lastSeen: ReturnSnapshot<string> = {
      revision: "r1",
      pendingDecisions: [makeDecision({ reviewId: "rev-1", revision: "r1" })],
      updates: [],
    };
    const current: ReturnSnapshot<string> = {
      revision: "r2",
      pendingDecisions: [makeDecision({ reviewId: "rev-1", revision: "r1" })],
      updates: [makeUpdate({ id: "u2", summary: "Base revision moved to r2." })],
    };

    const view = render(<ReturnHeader lastSeen={lastSeen} current={current} />);

    const region = view.getByRole("region", { name: "Since you left" });
    expect(region.textContent).toContain("Base revision moved to r2.");
    expect(region.textContent).toContain("Your review needs another look.");
    expect(view.queryByRole("button", { name: "Show me" })).toBeNull();
    expect(view.queryByRole("button", { name: "Dismiss" })).toBeNull();

    const newsOnlyCurrent: ReturnSnapshot<string> = {
      revision: "r2",
      pendingDecisions: [],
      updates: [makeUpdate({ id: "u2", summary: "Checks finished cleanly" })],
    };
    view.rerender(
      <ReturnHeader
        lastSeen={{ revision: "r1", pendingDecisions: [], updates: [] }}
        current={newsOnlyCurrent}
        onShowReview={() => {}}
        onDismiss={() => {}}
      />,
    );

    expect(view.getByRole("region", { name: "Since you left" }).textContent).toContain(
      "Checks finished cleanly.",
    );
    expect(view.queryByText("Your review needs another look.")).toBeNull();
    expect(view.queryByRole("button", { name: "Show me" })).toBeNull();
    expect(view.getByRole("button", { name: "Dismiss" })).not.toBeNull();
  });

  test("advances seen cursor only after visible render and keeps viewed separate from reviewed/authorized", () => {
    const lastSeen: ReturnSnapshot<string> = {
      revision: "r1",
      pendingDecisions: [],
      updates: [],
    };
    const current: ReturnSnapshot<string> = {
      revision: "r2",
      pendingDecisions: [makeDecision({ reviewId: "rev-1", blocking: true })],
      updates: [makeUpdate({ id: "u2", summary: "Checks finished" })],
    };
    const seenEvents: ReturnSeenEvent<string>[] = [];
    const onAdvanceSeen = mock((event: ReturnSeenEvent<string>) => {
      seenEvents.push(event);
    });
    const onDismiss = mock(() => {});

    const view = render(
      <ReturnHeader
        lastSeen={lastSeen}
        current={current}
        visible={false}
        onAdvanceSeen={onAdvanceSeen}
        onDismiss={onDismiss}
      />,
    );

    expect(view.container.innerHTML).toBe("");
    expect(onAdvanceSeen).not.toHaveBeenCalled();

    view.rerender(
      <ReturnHeader
        lastSeen={lastSeen}
        current={current}
        visible
        onAdvanceSeen={onAdvanceSeen}
        onDismiss={onDismiss}
      />,
    );

    expect(onAdvanceSeen).toHaveBeenCalledTimes(1);
    const event = seenEvents[0];
    expect(event?.snapshot).toBe(current);
    expect(event?.acknowledgment).toEqual({
      viewed: true,
      explicitlyReviewed: false,
      authorized: false,
    });
    expect(event?.summary.acknowledgment).toEqual({
      viewed: false,
      explicitlyReviewed: false,
      authorized: false,
    });

    // Re-rendering the same visible snapshot does not advance seen again.
    view.rerender(
      <ReturnHeader
        lastSeen={lastSeen}
        current={current}
        visible
        onAdvanceSeen={onAdvanceSeen}
        onDismiss={onDismiss}
      />,
    );
    expect(onAdvanceSeen).toHaveBeenCalledTimes(1);

    // Dismissing never promotes explicitlyReviewed or authorized.
    fireEvent.click(view.getByRole("button", { name: "Dismiss" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(current.pendingDecisions[0]?.explicitlyReviewed).toBe(false);
    expect(current.pendingDecisions[0]?.authorized).toBe(false);
  });

  test("renders optional unlabeled ruler when revisions contain covered and current, and supports custom labels", () => {
    const lastSeen: ReturnSnapshot<string> = {
      revision: "r1",
      pendingDecisions: [],
      updates: [],
    };
    const current: ReturnSnapshot<string> = {
      revision: "r3",
      pendingDecisions: [makeDecision({ reviewId: "rev-1", revision: "r1" })],
      updates: [makeUpdate({ id: "u2", summary: "New commit landed" })],
    };

    const view = render(
      <ReturnHeader
        lastSeen={lastSeen}
        current={current}
        ruler={{
          revisions: ["r1", "r2", "r3"],
          coveredRevision: "r1",
          currentRevision: "r3",
        }}
        labels={{
          returningLabel: "Updates while away",
          returningPending: "Please re-check this proposal.",
          showAction: "Jump to review",
          dismissAction: "Close notice",
        }}
        onShowReview={() => {}}
        onDismiss={() => {}}
      />,
    );

    expect(view.getByRole("region", { name: "Updates while away" })).not.toBeNull();
    expect(view.getByText("Please re-check this proposal.")).not.toBeNull();
    expect(view.getByRole("button", { name: "Jump to review" })).not.toBeNull();
    expect(view.getByRole("button", { name: "Close notice" })).not.toBeNull();

    const ruler = view.container.querySelector<HTMLElement>(".kb-chat-ruler");
    expect(ruler).not.toBeNull();
    expect(ruler?.getAttribute("aria-hidden")).toBe("true");
    expect(ruler?.getAttribute("data-tone")).toBe("behind");
    expect(ruler?.querySelector(".kb-chat-ruler-gap")).not.toBeNull();
    expect(ruler?.querySelector(".kb-chat-ruler-bar")).not.toBeNull();
    expect(ruler?.querySelector(".kb-chat-ruler-index")).not.toBeNull();
    expect(ruler?.querySelector(".kb-chat-ruler-label")).toBeNull();
    expect(Number(ruler?.style.getPropertyValue("--kb-chat-covered"))).toBeCloseTo(0.6 / 2.9, 5);
    expect(Number(ruler?.style.getPropertyValue("--kb-chat-current"))).toBeCloseTo(2.6 / 2.9, 5);

    // Unknown or missing revision omits the ruler.
    view.rerender(
      <ReturnHeader
        lastSeen={lastSeen}
        current={current}
        ruler={{
          revisions: ["r1", "r2"],
          coveredRevision: "r1",
          currentRevision: "r3",
        }}
      />,
    );
    expect(view.container.querySelector(".kb-chat-ruler")).toBeNull();
  });

  test("advances seen once when hidden or inert clears on the same snapshot", () => {
    const lastSeen: ReturnSnapshot<string> = {
      revision: "r1",
      pendingDecisions: [],
      updates: [],
    };
    const current: ReturnSnapshot<string> = {
      revision: "r2",
      pendingDecisions: [makeDecision({ reviewId: "rev-1", blocking: true })],
      updates: [makeUpdate({ id: "u2", summary: "Checks finished" })],
    };

    const onAdvanceHidden = mock((_event: ReturnSeenEvent<string>) => {});
    const hiddenView = render(
      <ReturnHeader lastSeen={lastSeen} current={current} hidden onAdvanceSeen={onAdvanceHidden} />,
    );
    expect(onAdvanceHidden).not.toHaveBeenCalled();

    hiddenView.rerender(
      <ReturnHeader
        lastSeen={lastSeen}
        current={current}
        hidden={false}
        onAdvanceSeen={onAdvanceHidden}
      />,
    );
    expect(onAdvanceHidden).toHaveBeenCalledTimes(1);
    hiddenView.unmount();

    const onAdvanceInert = mock((_event: ReturnSeenEvent<string>) => {});
    const inertView = render(
      <ReturnHeader lastSeen={lastSeen} current={current} inert onAdvanceSeen={onAdvanceInert} />,
    );
    expect(onAdvanceInert).not.toHaveBeenCalled();

    inertView.rerender(
      <ReturnHeader
        lastSeen={lastSeen}
        current={current}
        inert={false}
        onAdvanceSeen={onAdvanceInert}
      />,
    );
    expect(onAdvanceInert).toHaveBeenCalledTimes(1);
  });
});
