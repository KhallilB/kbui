import { cleanup, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, test } from "vitest";
import { PageHeader } from "../PageHeader/PageHeader";
import { Stat } from "../Stat/Stat";
import { Dashboard } from "./Dashboard";

afterEach(cleanup);

function expectRegions(root: Element | null, regions: string[]) {
  expect(root?.children).toHaveLength(regions.length);
  regions.forEach((name, index) => {
    expect(root?.children[index]).toHaveClass(name);
  });
}

describe("Dashboard", () => {
  test("renders header, metrics and panels regions in reading order", () => {
    const ref = createRef<HTMLDivElement>();
    const { container } = render(
      <Dashboard
        ref={ref}
        header={<PageHeader title="Sales" />}
        metrics={<Stat label="Revenue" value="$128,450" />}
        primary={<p>Channels</p>}
        secondary={<p>Goals</p>}
      />,
    );
    const root = container.querySelector(".kb-dashboard");
    expect(ref.current).toBe(root);
    expectRegions(root, ["kb-dashboard-header", "kb-dashboard-metrics", "kb-dashboard-panels"]);
    expectRegions(root?.querySelector(".kb-dashboard-panels") ?? null, [
      "kb-dashboard-primary",
      "kb-dashboard-secondary",
    ]);
    expect(root?.querySelector(".kb-dashboard-header")).toContainElement(
      screen.getByRole("heading", { level: 1, name: "Sales" }),
    );
    const metrics = root?.querySelector(".kb-dashboard-metrics");
    expect(metrics).toContainElement(screen.getByText("Revenue"));
    expect(metrics).toContainElement(screen.getByText("$128,450"));
    expect(root?.querySelector(".kb-dashboard-primary")).toHaveTextContent("Channels");
    expect(root?.querySelector(".kb-dashboard-secondary")).toHaveTextContent("Goals");
  });

  test("omits regions that are unset", () => {
    const { container } = render(<Dashboard primary={<p>Only panel</p>} />);
    const root = container.querySelector(".kb-dashboard");
    expectRegions(root, ["kb-dashboard-panels"]);
    expectRegions(root?.querySelector(".kb-dashboard-panels") ?? null, ["kb-dashboard-primary"]);
  });

  test("leaves out the panels region without primary or secondary content", () => {
    const { container } = render(<Dashboard header={<PageHeader title="Sales" />} />);
    expect(container.querySelector(".kb-dashboard-panels")).toBeNull();
  });

  test("passes native attributes to the root", () => {
    const { container } = render(
      <Dashboard
        role="region"
        aria-label="Store overview"
        id="overview"
        className="app-dashboard"
      />,
    );
    const root = container.querySelector(".kb-dashboard");
    expect(root).toHaveAttribute("id", "overview");
    expect(root).toHaveAttribute("aria-label", "Store overview");
    expect(root).toHaveClass("app-dashboard");
  });
});
