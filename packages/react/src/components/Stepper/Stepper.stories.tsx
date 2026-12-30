import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../Button/Button";
import { FormActions } from "../FormActions/FormActions";
import { Stack } from "../Stack/Stack";
import { Text } from "../Text/Text";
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

const publish = [
  { id: "build", label: "Build", detail: "Package 14 pages and 38 images." },
  { id: "preview", label: "Preview", detail: "Open the draft on a private link." },
  { id: "approve", label: "Approve", detail: "An editor signs off the final copy." },
  { id: "live", label: "Go live", detail: "Visitors see the new version." },
] as const;

function PublishSite() {
  const [index, setIndex] = useState(1);
  const step = publish[index] ?? publish[0];
  return (
    <Stack gap="lg">
      <Stepper label="Publish site" steps={publish} current={step.id} />
      <Text role="status">{step.detail}</Text>
      <FormActions>
        <Button disabled={index === 0} onClick={() => setIndex(index - 1)}>
          Back
        </Button>
        <Button
          variant="primary"
          disabled={index === publish.length - 1}
          onClick={() => setIndex(index + 1)}
        >
          Continue
        </Button>
      </FormActions>
    </Stack>
  );
}

export const MoveThroughSteps: Story = {
  render: () => <PublishSite />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [build, preview, approve] = canvas.getAllByRole("listitem");
    if (!build || !preview || !approve) throw new Error("Missing steps");
    const cap = (item: HTMLElement) =>
      getComputedStyle(item.querySelector(".kb-stepper-indicator") as HTMLElement);
    const filled = (item: HTMLElement) => {
      const fill = getComputedStyle(item, "::after");
      return Number.parseFloat(fill.width) * Number.parseFloat(fill.height);
    };
    if (!window.matchMedia("(forced-colors: active)").matches) {
      // Upcoming steps are empty seats; finished steps hold a filled cap.
      await expect(cap(approve).backgroundImage).toContain("gradient");
      await expect(cap(build).backgroundImage).toContain("gradient");
      await expect(cap(build).backgroundColor).not.toBe(cap(approve).backgroundColor);
    }
    await expect(getComputedStyle(preview, "::before").borderTopStyle).toBe("solid");
    await expect(filled(build)).toBeGreaterThan(0);
    await expect(filled(preview)).toBe(0);
    // An empty track must not animate, or it flashes when the layout turns.
    await expect(getComputedStyle(preview, "::after").transitionDuration).toBe("0s");

    const next = canvas.getByRole("button", { name: "Continue" });
    await userEvent.click(next);
    await expect(approve).toHaveAttribute("data-state", "current");
    await expect(canvas.getByRole("status")).toHaveTextContent("An editor signs off");
    await expect(next).toHaveFocus();
    await Promise.all(
      [build, preview].flatMap((step) =>
        step.getAnimations({ subtree: true }).map((animation) => animation.finished),
      ),
    );
    await expect(filled(build)).toBeGreaterThan(0);
    await expect(filled(preview)).toBeCloseTo(filled(build), 1);
    await waitFor(() =>
      expect(
        getComputedStyle(preview.querySelector(".kb-stepper-tick path") as Element)
          .strokeDashoffset,
      ).toBe("0px"),
    );

    await userEvent.click(canvas.getByRole("button", { name: "Back" }));
    await expect(approve).toHaveAttribute("data-state", "upcoming");
    await expect(filled(preview)).toBe(0);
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
      {
        id: "profile",
        label: "Profile",
        indicator: (
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <circle cx="12" cy="8" r="4" strokeWidth="2" />
            <path d="M4 21a8 8 0 0 1 16 0" strokeWidth="2" strokeLinecap="round" />
          </svg>
        ),
      },
      { id: "review", label: "Review", indicator: "⚑" },
    ],
  },
  play: async ({ canvasElement }) => {
    const icon = canvasElement.querySelector(".kb-stepper-indicator svg") as SVGElement;
    const cap = (icon.parentElement as HTMLElement).getBoundingClientRect();
    // Clear of the current ring on every side.
    await expect(icon.getBoundingClientRect().width).toBeLessThanOrEqual(cap.width - 8);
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
