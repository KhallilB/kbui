import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, test } from "vitest";
import { Tooltip } from "./Tooltip";

describe("Tooltip", () => {
  test("renders a floating hint without hosting an overlay plane", async () => {
    render(
      <Tooltip content="Copy link" delay={0}>
        <button type="button">Share</button>
      </Tooltip>,
    );
    await userEvent.hover(screen.getByRole("button", { name: "Share" }));
    const popup = (await screen.findByText("Copy link")).closest(".kb-tooltip");
    expect(popup).toHaveAttribute("data-kb-surface", "floating");
    // Tooltips hold no controls, so they never need the overlay compositor plane.
    expect(popup).not.toHaveAttribute("data-kb-overlay-surface");
  });

  test("shows its content when the trigger is hovered and forwards popup ref", async () => {
    const ref = createRef<HTMLDivElement>();
    render(
      <Tooltip ref={ref} content="Stop worker" delay={0}>
        <button type="button" aria-label="Stop">
          x
        </button>
      </Tooltip>,
    );
    expect(screen.queryByText("Stop worker")).toBeNull();
    await userEvent.hover(screen.getByRole("button", { name: "Stop" }));
    const popup = await screen.findByText("Stop worker");
    expect(popup.closest(".kb-tooltip")).not.toBeNull();
    expect(ref.current).toBe(popup.closest(".kb-tooltip"));
  });
  test("supports a themed portal host and popup class", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    render(
      <Tooltip content="Theme hint" delay={0} container={host} className="custom-hint">
        <button type="button">Hint</button>
      </Tooltip>,
    );
    await userEvent.hover(screen.getByRole("button", { name: "Hint" }));
    const hint = await screen.findByText("Theme hint");
    expect(host).toContainElement(hint);
    expect(hint).toHaveClass("custom-hint");
    host.remove();
  });
});
