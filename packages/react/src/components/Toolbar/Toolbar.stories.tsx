import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { Toolbar } from "./Toolbar";

const meta = {
  title: "Components/Toolbar",
  component: Toolbar,
  tags: ["autodocs"],
} satisfies Meta<typeof Toolbar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Toolbar aria-label="Worker actions">
      <Toolbar.Group>
        <Toolbar.Button>Copy</Toolbar.Button>
        <Toolbar.Button>Open log</Toolbar.Button>
      </Toolbar.Group>
      <Toolbar.Separator />
      <Toolbar.Button variant="danger">Stop</Toolbar.Button>
    </Toolbar>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const bar = within(canvasElement).getByRole("toolbar", { name: "Worker actions" });
    const copy = within(bar).getByRole("button", { name: "Copy" });
    const openLog = within(bar).getByRole("button", { name: "Open log" });
    const stop = within(bar).getByRole("button", { name: "Stop" });

    await userEvent.tab();
    expect(copy).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    expect(openLog).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    expect(stop).toHaveFocus();
    if (!matchMedia("(forced-colors: active)").matches) {
      const style = getComputedStyle(stop);
      expect(style.outlineColor).toBe(style.color);
    }
  },
};
