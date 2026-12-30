import { render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, test } from "vitest";
import { EmptyState } from "./EmptyState";

describe("EmptyState", () => {
  test("renders title as h3 by default, description, actions, and forwards ref", () => {
    const ref = createRef<HTMLDivElement>();
    const { container } = render(
      <EmptyState
        ref={ref}
        title="No deployments yet"
        description="Connect a repository to trigger your first build."
        actions={<button type="button">Connect repository</button>}
      />,
    );
    const root = container.querySelector(".kb-emptystate");
    expect(ref.current).toBe(root);
    expect(root).toHaveAttribute("data-size", "md");
    expect(root).toHaveAttribute("data-variant", "surface");
    expect(root).toHaveAttribute("data-tone", "neutral");
    expect(root).not.toHaveAttribute("role");

    const heading = screen.getByRole("heading", { level: 3, name: "No deployments yet" });
    expect(heading).toHaveClass("kb-emptystate-title");
    expect(container.querySelector(".kb-emptystate-description")).toHaveTextContent(
      "Connect a repository to trigger your first build.",
    );
    expect(screen.getByRole("button", { name: "Connect repository" })).toBeInTheDocument();
  });

  test("renders optional icon as decorative, eyebrow, body children, footer, and custom headingLevel", () => {
    const { container } = render(
      <EmptyState
        headingLevel={2}
        eyebrow="Search results"
        title="No matching incidents"
        description="Try clearing the severity filter or broadening your date range."
        icon={<svg data-testid="empty-icon" />}
        actions={<button type="button">Reset filters</button>}
        footer="Showing 0 of 48 total incidents"
      >
        <div>Active filter: Critical</div>
      </EmptyState>,
    );
    expect(screen.getByRole("heading", { level: 2, name: "No matching incidents" })).toBeVisible();
    const icon = container.querySelector(".kb-emptystate-icon");
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByTestId("empty-icon")).toBeInTheDocument();
    expect(container.querySelector(".kb-emptystate-eyebrow")).toHaveTextContent("Search results");
    expect(container.querySelector(".kb-emptystate-body")).toHaveTextContent(
      "Active filter: Critical",
    );
    expect(container.querySelector(".kb-emptystate-footer")).toHaveTextContent(
      "Showing 0 of 48 total incidents",
    );
  });

  test("live adds role=status for dynamic empty or recoverable error states", () => {
    render(
      <EmptyState
        live
        tone="danger"
        title="Unable to load audit log"
        description="The telemetry service timed out before returning events."
        actions={<button type="button">Retry</button>}
      />,
    );
    const status = screen.getByRole("status");
    expect(status).toHaveClass("kb-emptystate");
    expect(status).toHaveAttribute("data-tone", "danger");
  });

  test.each([
    ["sm", "subtle", "info"],
    ["lg", "plain", "warning"],
  ] as const)("combines %s sizing with the %s variant and %s tone", (size, variant, tone) => {
    const { container } = render(
      <EmptyState size={size} variant={variant} tone={tone} title="Empty" />,
    );
    const root = container.querySelector(".kb-emptystate");
    expect(root).toHaveAttribute("data-size", size);
    expect(root).toHaveAttribute("data-variant", variant);
    expect(root).toHaveAttribute("data-tone", tone);
  });
});
