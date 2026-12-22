import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor, within } from "storybook/test";
import { PaperReview } from "./PaperReview";

const meta = {
  title: "Themes/Paper",
  component: PaperReview,
  parameters: { layout: "centered" },
} satisfies Meta<typeof PaperReview>;
export default meta;

export const Review: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole("button", { name: "Approve" });
    await waitFor(() => expect(button).toHaveAttribute("data-kb-resin-mode", "css"));
    expect(button.closest("section")).toHaveAttribute("data-theme", "light");
    const edge = getComputedStyle(button, "::after").boxShadow;
    if (matchMedia("(forced-colors: active)").matches) {
      expect(edge).toBe("none");
    } else {
      expect(getComputedStyle(button).colorScheme).toBe("light");
      expect(edge).toContain("inset");
    }
    button.click();
    await expect(await canvas.findByText("Approved")).toBeVisible();
    canvas.getByRole("button", { name: "Undo approval" }).click();
    await expect(await canvas.findByText("Approval needed")).toBeVisible();
  },
};
