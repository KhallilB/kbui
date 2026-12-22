import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { Stepper } from "./Stepper";

const meta = {
  title: "Components/Stepper",
  component: Stepper,
  tags: ["autodocs"],
  args: {
    label: "Account setup",
    current: "profile",
    steps: [
      { id: "account", label: "Account", href: "#account" },
      { id: "profile", label: "Profile", href: "#profile" },
      { id: "team", label: "Team" },
      { id: "review", label: "Review" },
    ],
  },
} satisfies Meta<typeof Stepper>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("link", { name: /Profile/ })).toHaveAttribute(
      "aria-current",
      "step",
    );
    await expect(canvas.queryByRole("link", { name: /Team/ })).toBeNull();
  },
};

export const LongLabels: Story = {
  args: {
    current: "billing",
    steps: [
      { id: "account", label: "Create your organization account", href: "#account" },
      { id: "identity", label: "Confirm your identity and contact details", href: "#identity" },
      { id: "billing", label: "Add billing information and tax identifiers" },
      { id: "team", label: "Invite teammates and assign their responsibilities" },
      { id: "integrations", label: "Connect the services your organization already uses" },
      { id: "review", label: "Review everything before you finish" },
    ],
  },
};

export const CustomIndicators: Story = {
  args: {
    steps: [
      { id: "account", label: "Account", indicator: "★" },
      { id: "profile", label: "Profile", indicator: "✎" },
      { id: "review", label: "Review", indicator: "⚑" },
    ],
  },
};

export const RightToLeft: Story = {
  args: {
    label: "إعداد الحساب",
    current: "profile",
    steps: [
      { id: "account", label: "الحساب", href: "#account" },
      { id: "profile", label: "الملف الشخصي" },
      { id: "review", label: "المراجعة" },
    ],
    stateLabels: { complete: "مكتملة", current: "الخطوة الحالية", upcoming: "لم تبدأ" },
  },
  render: (args) => (
    <div dir="rtl">
      <Stepper {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const [first, second] = within(canvasElement).getAllByRole("listitem");
    if (!first || !second) throw new Error("Missing steps");
    const a = first.getBoundingClientRect();
    const b = second.getBoundingClientRect();
    // The next step sits to the left in a row, or below in a column.
    await expect(b.right <= a.left + 1 || b.top >= a.bottom - 1).toBe(true);
  },
};
