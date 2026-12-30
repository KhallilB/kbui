import type { Meta, StoryObj } from "@storybook/react-vite";
import { type CSSProperties, useState } from "react";
import { expect, waitFor, within } from "storybook/test";
import { Skeleton } from "../Skeleton/Skeleton";
import { Button } from "./Button";

const meta = {
  title: "Components/Button",
  component: Button,
  tags: ["autodocs"],
  args: { children: "Save changes" },
  argTypes: {
    variant: { control: "select", options: ["primary", "secondary", "ghost", "danger"] },
    size: { control: "select", options: ["sm", "md", "lg", "icon"] },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = {
  play: async ({ canvasElement }) => {
    if (window.matchMedia("(forced-colors: active)").matches) return;
    const button = within(canvasElement).getByRole("button", { name: "Save changes" });
    expect(button).toHaveAttribute("data-kb-surface", "raised");
    if (button.getAttribute("data-kb-resin-mode") === "webgl") {
      expect(
        canvasElement.ownerDocument.querySelector("[data-kb-resin-compositor]"),
      ).toBeInTheDocument();
      return;
    }
    const accent = document.createElement("span");
    accent.style.color = "var(--kb-color-action)";
    button.append(accent);
    try {
      expect(getComputedStyle(button).backgroundColor).toBe(getComputedStyle(accent).color);
    } finally {
      accent.remove();
    }
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      expect(getComputedStyle(button).boxShadow).not.toBe("none");
    }
  },
};
export const Secondary: Story = { args: { variant: "secondary" } };
export const Ghost: Story = { args: { variant: "ghost" } };
export const Danger: Story = { args: { variant: "danger", children: "Delete draft" } };
export const Sizes: Story = {
  render: (args) => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
      <Button {...args} size="sm">
        Small
      </Button>
      <Button {...args} size="md">
        Medium
      </Button>
      <Button {...args} size="lg">
        Large
      </Button>
    </div>
  ),
};
export const Disabled: Story = { args: { disabled: true } };
export const Loading: Story = { args: { loading: true } };

export const LoadingInteraction: Story = {
  tags: ["!dev", "!autodocs"],
  render: function Example() {
    const [loading, setLoading] = useState(false);
    return (
      <Button loading={loading} onClick={() => setLoading(true)}>
        Save changes
      </Button>
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const button = within(canvasElement).getByRole("button", { name: "Save changes" });
    const width = button.getBoundingClientRect().width;
    button.focus();
    await userEvent.keyboard("{Enter}");
    await expect(button).toHaveFocus();
    await expect(button).toHaveAttribute("aria-busy", "true");
    expect(button.getBoundingClientRect().width).toBe(width);
    const spinner = button.querySelector(".kb-button-spinner");
    await waitFor(() => expect(spinner).toBeVisible());
    expect(spinner?.getAttribute("aria-hidden")).toBe("true");
    const buttonBounds = button.getBoundingClientRect();
    const spinnerBounds = spinner?.getBoundingClientRect();
    expect(spinnerBounds && spinnerBounds.left + spinnerBounds.width / 2).toBeCloseTo(
      buttonBounds.left + width / 2,
    );
  },
};

export const AsLink: Story = {
  // biome-ignore lint/a11y/useAnchorContent: Base UI render injects children
  args: { render: <a href="#docs" />, nativeButton: false, role: "link", children: "View project" },
};
export const IconOnly: Story = {
  args: {
    size: "icon",
    variant: "secondary",
    "aria-label": "Stop",
    children: (
      <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <rect x="4" y="4" width="8" height="8" rx="1" />
      </svg>
    ),
  },
};

export const ThemeScopes: Story = {
  tags: ["!dev", "!autodocs"],
  render: () => (
    <div data-theme="light" style={{ background: "var(--kb-color-bg)", padding: 16 }}>
      <Button>Outer light action</Button>
      <div data-theme="dark" style={{ background: "var(--kb-color-bg)", padding: 16 }}>
        <Button>Dark action</Button>
        <div data-theme="light" style={{ background: "var(--kb-color-bg)", padding: 16 }}>
          <Button>Inner light action</Button>
        </div>
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    if (window.matchMedia("(forced-colors: active)").matches) return;
    const canvas = within(canvasElement);
    const outer = getComputedStyle(canvas.getByRole("button", { name: "Outer light action" }));
    const dark = getComputedStyle(canvas.getByRole("button", { name: "Dark action" }));
    const inner = getComputedStyle(canvas.getByRole("button", { name: "Inner light action" }));
    expect(inner.backgroundColor).toBe(outer.backgroundColor);
    expect(inner.color).toBe(outer.color);
    expect(dark.backgroundColor).not.toBe(outer.backgroundColor);
    expect(dark.color).toBe("rgb(255, 255, 255)");
  },
};

export const MotionTokens: Story = {
  tags: ["!dev", "!autodocs"],
  args: { variant: "secondary" },
  render: (args) => (
    <div
      style={
        {
          "--kb-button-motion-duration": "300ms",
          backgroundColor: "var(--kb-color-bg)",
          position: "relative",
        } as CSSProperties
      }
    >
      <Button {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    if (!window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const button = within(canvasElement).getByRole("button", { name: "Save changes" });
    expect(button).toHaveAttribute("data-kb-resin-mode", "css");
    const buttonStyle = getComputedStyle(button);
    expect(buttonStyle.translate).toBe("none");
    const properties = buttonStyle.transitionProperty.split(", ");
    const durations = buttonStyle.transitionDuration.split(", ");
    for (const property of ["background-color", "border-color", "box-shadow", "color"]) {
      const index = properties.indexOf(property);
      expect(index, property).toBeGreaterThanOrEqual(0);
      expect(durations[index % durations.length], property).toBe("0.3s");
    }
    const label = within(button).getByText("Save changes");
    expect(getComputedStyle(label).transitionProperty).toBe("translate");
  },
};

export const CssPaint: Story = {
  tags: ["forced-colors", "!dev", "!autodocs"],
  render: () => (
    <div
      data-kb-renderer="css"
      style={
        {
          "--kb-button-edge-size": "3px",
          "--kb-button-primary-edge": "#123456",
          "--kb-button-secondary-edge": "#654321",
          "--kb-button-secondary-border": "#2468ac",
        } as CSSProperties
      }
    >
      <Button>Save</Button>
      <Button variant="secondary">Edit</Button>
      <Button disabled>Disabled</Button>
      <Button loading>Pending</Button>
      <Skeleton variant="auto" loading>
        <Button variant="secondary">Follow</Button>
      </Skeleton>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const button = (name: string) => within(canvasElement).getByRole("button", { name });
    const edge = (node: HTMLElement) => getComputedStyle(node, "::after").boxShadow;
    for (const name of ["Pending", "Disabled"]) expect(edge(button(name))).toBe("none");
    const placeholder = within(canvasElement).getByText("Follow").closest("button");
    if (!placeholder) throw new Error("Missing placeholder button");
    await waitFor(() => expect(placeholder).toHaveAttribute("data-kb-resin-mode", "css"));
    expect(edge(placeholder)).toBe("none");
    for (const [name, color] of [
      ["Save", "rgb(18, 52, 86)"],
      ["Edit", "rgb(101, 67, 33)"],
    ] as const) {
      const node = button(name);
      await waitFor(() => expect(node).toHaveAttribute("data-kb-resin-mode", "css"));
      if (window.matchMedia("(forced-colors: active)").matches) {
        expect(edge(node)).toBe("none");
        continue;
      }
      expect(edge(node)).toContain(color);
      expect(edge(node)).toContain("inset");
      expect(edge(node)).toContain("-3px");
      const bounds = node.getBoundingClientRect().toJSON();
      node.style.setProperty("--kb-button-edge-size", "0px");
      expect(edge(node)).not.toContain("-3px");
      expect(node.getBoundingClientRect().toJSON()).toEqual(bounds);
      node.style.removeProperty("--kb-button-edge-size");
    }
    if (!window.matchMedia("(forced-colors: active)").matches) {
      expect(getComputedStyle(button("Edit")).borderColor).toBe("rgb(36, 104, 172)");
    }
  },
};
