import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { Button } from "../Button/Button";
import { FormActions } from "./FormActions";

const meta = {
  title: "Components/FormActions",
  component: FormActions,
  tags: ["autodocs"],
  args: {
    align: "end",
    divider: false,
  },
  argTypes: {
    align: { control: "select", options: ["end", "start", "between"] },
  },
} satisfies Meta<typeof FormActions>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <FormActions {...args}>
      <Button variant="ghost">Cancel</Button>
      <Button type="submit">Save changes</Button>
    </FormActions>
  ),
};
export const WithDivider: Story = {
  args: { divider: true },
  render: (args) => (
    <FormActions {...args}>
      <Button variant="secondary">Save draft</Button>
      <Button type="submit">Publish</Button>
    </FormActions>
  ),
};
export const SplitAlignment: Story = {
  args: { align: "between", divider: true },
  render: (args) => (
    <FormActions {...args}>
      <Button variant="ghost">Reset defaults</Button>
      <Button type="submit">Apply settings</Button>
    </FormActions>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const reset = canvas.getByRole("button", { name: "Reset defaults" });
    const apply = canvas.getByRole("button", { name: "Apply settings" });
    const actions = reset.closest(".kb-formactions");
    if (!actions) throw new Error("Missing actions");
    const style = getComputedStyle(actions);
    expect(Number.parseFloat(style.borderTopWidth)).toBeGreaterThan(0);
    expect(style.borderTopColor).not.toBe("rgba(0, 0, 0, 0)");
    const bounds = actions.getBoundingClientRect();
    const start = reset.getBoundingClientRect();
    const end = apply.getBoundingClientRect();
    expect(start.left).toBeCloseTo(bounds.left, 0);
    expect(end.right).toBeCloseTo(bounds.right, 0);
    expect(end.left).toBeGreaterThan(start.right);
  },
};
