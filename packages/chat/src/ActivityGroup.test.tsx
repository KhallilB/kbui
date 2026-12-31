import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, render } from "@testing-library/react/pure";
// @ts-expect-error jsdom does not ship bundled TypeScript declarations
import { JSDOM } from "jsdom";
import { ActivityGroup, type ActivityStep } from "./ActivityGroup";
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
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  cleanup();
});

describe("ActivityGroup", () => {
  test("shows current step with shimmer and keeps list open with disabled toggle while running", () => {
    const steps: readonly ActivityStep[] = [
      { id: "1", label: "Read packages/chat/src/Root.tsx", outcome: "passed" },
      { id: "2", label: "Check token contrast", outcome: "running" },
    ];

    const view = render(<ActivityGroup phase="running" steps={steps} summary="Read 2 files" />);
    const root = view.container.querySelector<HTMLElement>(".kb-chat-activity");
    expect(root?.getAttribute("data-phase")).toBe("live");
    expect(root?.getAttribute("data-open")).toBe("true");
    expect(root?.getAttribute("data-outcome")).toBe("running");

    const toggle = view.getByRole("button", { name: "Check token contrast" });
    expect((toggle as HTMLButtonElement).disabled).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const shimmer = toggle.querySelector(".kb-chat-now");
    expect(shimmer?.textContent).toBe("Check token contrast");

    const bodyId = toggle.getAttribute("aria-controls");
    expect(bodyId).toBeTruthy();
    const fold = bodyId ? document.getElementById(bodyId) : null;
    expect(fold?.getAttribute("data-open")).toBe("true");
    expect(fold?.hasAttribute("inert")).toBe(false);

    const items = view.container.querySelectorAll(".kb-chat-activity li");
    expect(items.length).toBe(2);
    expect(items[0]?.getAttribute("data-outcome")).toBe("passed");
    expect(items[0]?.textContent).toContain("Done");
    expect(items[1]?.getAttribute("data-outcome")).toBe("running");
    expect(items[1]?.textContent).toContain("Running");
  });

  test("folds to host summary when finished and toggles open/closed on click", () => {
    const steps: readonly ActivityStep[] = [
      { id: "1", label: "Read package.json", outcome: "passed" },
      { id: "2", label: "Read styles.css", outcome: "passed" },
    ];

    const view = render(<ActivityGroup phase="done" steps={steps} summary="Read 6 files" />);
    const root = view.container.querySelector<HTMLElement>(".kb-chat-activity");
    expect(root?.getAttribute("data-phase")).toBe("done");
    expect(root?.getAttribute("data-open")).toBe("false");
    expect(root?.getAttribute("data-outcome")).toBe("passed");

    const toggle = view.getByRole("button", { name: "Read 6 files" });
    expect((toggle as HTMLButtonElement).disabled).toBe(false);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.querySelector(".kb-chat-now")).toBeNull();

    const bodyId = toggle.getAttribute("aria-controls") ?? "";
    const fold = document.getElementById(bodyId);
    expect(fold?.getAttribute("data-open")).toBe("false");
    expect(fold?.hasAttribute("inert")).toBe(true);

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(root?.getAttribute("data-open")).toBe("true");
    expect(fold?.getAttribute("data-open")).toBe("true");
    expect(fold?.hasAttribute("inert")).toBe(false);
  });

  test("formats stopped counts accurately and only claims Nothing was changed when host confirms", () => {
    const steps: readonly ActivityStep[] = [
      { id: "1", label: "Scan workspace", outcome: "passed" },
      { id: "2", label: "Run typecheck", outcome: "passed" },
      { id: "3", label: "Build package", outcome: "running" },
    ];

    const withTotal = render(<ActivityGroup phase="stopped" steps={steps} totalSteps={6} />);
    expect(withTotal.getByRole("button", { name: "Stopped after 2 of 6." })).not.toBeNull();
    expect(withTotal.container.textContent).not.toContain("Nothing was changed.");
    cleanup();

    const withoutTotal = render(<ActivityGroup phase="stopped" steps={steps} />);
    expect(withoutTotal.getByRole("button", { name: "Stopped after 2 steps." })).not.toBeNull();
    expect(withoutTotal.container.textContent).not.toContain("Nothing was changed.");
    cleanup();

    const confirmed = render(
      <ActivityGroup phase="stopped" steps={steps} totalSteps={6} nothingChanged />,
    );
    expect(
      confirmed.getByRole("button", { name: "Stopped after 2 of 6. Nothing was changed." }),
    ).not.toBeNull();
    cleanup();

    // Live transition from running -> stopped announces once through Chat.Root live region.
    const liveView = render(
      <Root>
        <ActivityGroup phase="running" steps={steps} totalSteps={6} />
      </Root>,
    );
    const liveRegion = liveView.container.querySelector('[role="status"]');
    expect(liveRegion?.textContent).toBe("");

    liveView.rerender(
      <Root>
        <ActivityGroup phase="stopped" steps={steps} totalSteps={6} nothingChanged />
      </Root>,
    );
    expect(liveRegion?.textContent).toBe("Stopped. Nothing was changed.");
  });

  test("namespaces stop announcement keys per ActivityGroup so consecutive stops both announce", () => {
    const steps: readonly ActivityStep[] = [{ id: "1", label: "Run check", outcome: "running" }];
    const view = render(
      <Root>
        <ActivityGroup phase="running" steps={steps} />
        <ActivityGroup phase="running" steps={steps} />
      </Root>,
    );
    const liveRegion = view.container.querySelector('[role="status"]');
    expect(liveRegion?.textContent).toBe("");

    view.rerender(
      <Root>
        <ActivityGroup phase="stopped" steps={steps} nothingChanged />
        <ActivityGroup phase="running" steps={steps} />
      </Root>,
    );
    const firstSpan = liveRegion?.firstElementChild;
    expect(firstSpan?.textContent).toBe("Stopped. Nothing was changed.");

    view.rerender(
      <Root>
        <ActivityGroup phase="stopped" steps={steps} nothingChanged />
        <ActivityGroup phase="stopped" steps={steps} nothingChanged />
      </Root>,
    );
    const secondSpan = liveRegion?.firstElementChild;
    expect(secondSpan?.textContent).toBe("Stopped. Nothing was changed.");
    expect(secondSpan !== firstSpan).toBe(true);
  });

  test("keeps failed step in place with danger cross, visible state word, and folded failure count", () => {
    const steps: readonly ActivityStep[] = [
      { id: "1", label: "Read config", outcome: "passed" },
      { id: "2", label: "Run migrations", outcome: "failed" },
      { id: "3", label: "Collect logs", outcome: "passed" },
    ];

    const view = render(<ActivityGroup phase="done" steps={steps} summary="Ran 3 checks" />);
    const root = view.container.querySelector<HTMLElement>(".kb-chat-activity");
    expect(root?.getAttribute("data-outcome")).toBe("failed");

    const toggle = view.getByRole("button", { name: "Ran 3 checks, 1 failed" });
    fireEvent.click(toggle);

    const items = [...view.container.querySelectorAll<HTMLLIElement>(".kb-chat-activity li")];
    expect(items.length).toBe(3);
    expect(items[1]?.textContent).toContain("Run migrations");
    expect(items[1]?.textContent).toContain("Failed");
    expect(items[1]?.getAttribute("data-outcome")).toBe("failed");

    const failedMark = items[1]?.querySelector<HTMLElement>(".kb-chat-mark");
    expect(failedMark?.getAttribute("data-outcome")).toBe("failed");
    expect(failedMark?.getAttribute("data-freshness")).toBe("fresh");

    const statusWord = items[1]?.querySelector<HTMLElement>(".kb-chat-step-status");
    expect(statusWord?.textContent).toBe("Failed");
  });

  test("marks only steps appended while running with data-arriving and never initial steps", () => {
    const initial: readonly ActivityStep[] = [
      { id: "s1", label: "Read config", outcome: "passed" },
      { id: "s2", label: "Check queue", outcome: "running" },
    ];
    const view = render(<ActivityGroup phase="running" steps={initial} />);
    const attrs = () =>
      [...view.container.querySelectorAll<HTMLLIElement>(".kb-chat-activity li")].map((li) =>
        li.getAttribute("data-arriving"),
      );
    expect(attrs()).toEqual([null, null]);

    view.rerender(
      <ActivityGroup
        phase="running"
        steps={[
          { id: "s1", label: "Read config", outcome: "passed" },
          { id: "s2", label: "Check queue", outcome: "passed" },
          { id: "s3", label: "Compare revision", outcome: "running" },
        ]}
      />,
    );
    expect(attrs()).toEqual([null, null, "true"]);
  });
});
