import type { Meta, StoryObj } from "@storybook/react-vite";
import { type CSSProperties, useRef } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { settleTransitions } from "../../protocol/story-transitions";
import { Button } from "../Button/Button";
import { Tooltip } from "./Tooltip";

function Stop() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <rect x="4" y="4" width="8" height="8" rx="1" />
    </svg>
  );
}

const meta = {
  title: "Components/Tooltip",
  component: Tooltip,
  tags: ["autodocs"],
  args: {
    content: "Stop worker",
    delay: 0,
    children: (
      <Button size="icon" variant="secondary" aria-label="Stop">
        <Stop />
      </Button>
    ),
  },
} satisfies Meta<typeof Tooltip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OnHover: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.hover(within(canvasElement).getByRole("button", { name: "Stop" }));
    const popup = await within(document.body).findByText("Stop worker");
    await settleTransitions(popup);
    await waitFor(() => expect(popup).toBeVisible());
  },
};

export const Keyboard: Story = {
  tags: ["!dev", "!autodocs"],
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole("button", { name: "Stop" });
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.tab();
    await waitFor(() => expect(page.getByRole("tooltip")).toBeVisible());
    await expect(trigger).toHaveAccessibleDescription("Stop worker");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(page.queryByRole("tooltip")).toBeNull());
    await expect(trigger).toHaveFocus();
  },
};

export const NestedTheme: Story = {
  tags: ["!dev", "!autodocs"],
  render: function NestedTheme(args) {
    const host = useRef<HTMLDivElement>(null);
    return (
      <div
        ref={host}
        style={
          {
            "--kb-popup-background": "#fff2df",
            "--kb-color-fg": "#261b22",
            "--kb-popup-border": "#261b22",
            "--kb-popup-motion-duration": "180ms",
          } as CSSProperties
        }
      >
        <Tooltip {...args} container={host} className="surface-hint" />
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    await userEvent.hover(within(canvasElement).getByRole("button", { name: "Stop" }));
    const hint = await within(canvasElement).findByText("Stop worker");
    await settleTransitions(hint);
    await waitFor(() => expect(hint).toBeVisible());
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      await expect(getComputedStyle(hint).backgroundColor).toBe("rgb(255, 242, 223)");
    } else {
      await expect(getComputedStyle(hint).backgroundColor).toMatch(
        /^(rgba\(255, 242, 223, 0\.66\)|color\(srgb 1 0\.9490\d* 0\.8745\d* \/ 0\.66\))$/,
      );
    }
    await expect(getComputedStyle(hint).transitionDuration).toBe(
      reducedMotion ? "0s" : "0.18s, 0.18s",
    );
  },
};
