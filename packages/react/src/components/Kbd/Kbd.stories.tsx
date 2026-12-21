import type { Meta, StoryObj } from "@storybook/react-vite";
import { Kbd } from "./Kbd";

const meta = {
  title: "Components/Kbd",
  component: Kbd,
  tags: ["autodocs"],
  args: { keys: ["Ctrl", "K"] },
  argTypes: {
    size: { control: "select", options: ["sm", "md"] },
  },
} satisfies Meta<typeof Kbd>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Symbols: Story = { args: { keys: ["⌘", "K"], label: "Command K" } };
export const Small: Story = { args: { keys: ["Esc"], label: "Escape", size: "sm" } };
