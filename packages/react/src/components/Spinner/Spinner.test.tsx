import { render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, test } from "vitest";
import { Spinner } from "./Spinner";

describe("Spinner", () => {
  test("renders an accessible status indicator with default label and forwards ref", () => {
    const ref = createRef<HTMLSpanElement>();
    const { container } = render(<Spinner ref={ref} />);
    const root = screen.getByRole("status");
    expect(ref.current).toBe(root);
    expect(root).toHaveClass("kb-spinner");
    expect(root).toHaveAttribute("aria-live", "polite");
    expect(root).toHaveAttribute("data-size", "md");
    expect(root).toHaveAttribute("data-tone", "accent");
    expect(root).toHaveAttribute("data-variant", "ring");
    expect(root).toHaveAttribute("data-appearance", "plain");
    expect(root).not.toHaveAttribute("data-show-label");
    const icon = container.querySelector(".kb-spinner-icon");
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelector(".kb-spinner-track")).not.toBeNull();
    expect(container.querySelector(".kb-spinner-arc")).not.toBeNull();
    const label = container.querySelector(".kb-spinner-label");
    expect(label).toHaveClass("kb-sr-only");
    expect(label).toHaveTextContent("Loading");
  });

  test("renders visible label when showLabel is true", () => {
    const { container } = render(<Spinner label="Saving changes" showLabel />);
    const root = screen.getByRole("status");
    expect(root).toHaveAttribute("data-show-label", "");
    const label = container.querySelector(".kb-spinner-label");
    expect(label).not.toHaveClass("kb-sr-only");
    expect(label).toHaveTextContent("Saving changes");
  });

  test("supports decorative mode for busy buttons without duplicate live status", () => {
    const { container } = render(<Spinner decorative tone="current" size="sm" />);
    expect(screen.queryByRole("status")).toBeNull();
    const root = container.querySelector(".kb-spinner");
    expect(root).toHaveAttribute("aria-hidden", "true");
    expect(root).not.toHaveAttribute("aria-live");
    expect(root).toHaveAttribute("data-tone", "current");
    expect(root).toHaveAttribute("data-size", "sm");
    expect(container.querySelector(".kb-spinner-label")).toBeNull();
  });

  test("renders dual counter-rotating arcs and core node for orbit variant", () => {
    const { container } = render(
      <Spinner
        variant="orbit"
        appearance="pill"
        size="lg"
        tone="info"
        className="custom-root"
        classNames={{ core: "slot-core" }}
      />,
    );
    const root = screen.getByRole("status");
    expect(root).toHaveClass("custom-root");
    expect(root).toHaveAttribute("data-size", "lg");
    expect(root).toHaveAttribute("data-tone", "info");
    expect(root).toHaveAttribute("data-appearance", "pill");
    expect(root).toHaveAttribute("data-variant", "orbit");
    expect(container.querySelectorAll(".kb-spinner-track")).toHaveLength(2);
    expect(container.querySelectorAll(".kb-spinner-arc")).toHaveLength(2);
    const core = container.querySelector(".kb-spinner-core");
    expect(core).toHaveClass("slot-core");
  });

  test.each([
    ["dots", "dot", "success"],
    ["bars", "bar", "warning"],
  ] as const)("renders styled %s and announces progress once", (variant, part, tone) => {
    render(<Spinner variant={variant} tone={tone} classNames={{ dot: "wave", bar: "wave" }} />);
    const root = screen.getByRole("status");
    expect(root).toHaveAttribute("data-variant", variant);
    expect(root).toHaveAttribute("data-tone", tone);
    const marks = root.querySelectorAll(`.kb-spinner-${part}`);
    expect(marks.length).toBeGreaterThan(0);
    for (const mark of marks) expect(mark).toHaveClass("wave");
  });
});
