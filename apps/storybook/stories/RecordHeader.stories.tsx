import { Button, PageHeader, Text, Toolbar } from "@kb.ui/react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";

const meta = { title: "Validation/Record header" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const CoordinatedActions: Story = {
  render: () => (
    <main>
      <PageHeader
        title="Website accessibility audit"
        description="Review findings and prepare the next delivery."
        meta={
          <>
            <Text as="span" size="sm">
              Status: In review
            </Text>
            <Text as="span" size="sm" tone="muted">
              Owner: Maya Chen
            </Text>
          </>
        }
        actions={
          <Toolbar aria-label="Audit actions">
            <Toolbar.Button variant="secondary">Print</Toolbar.Button>
            <Toolbar.Button variant="primary">Approve</Toolbar.Button>
          </Toolbar>
        }
      />
      <Button variant="ghost">View findings</Button>
    </main>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("toolbar", { name: "Audit actions" })).toBeVisible();
    canvas.getByRole("button", { name: "Print" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    await expect(canvas.getByRole("button", { name: "Approve" })).toHaveFocus();
    await userEvent.tab();
    await expect(canvas.getByRole("button", { name: "View findings" })).toHaveFocus();
  },
};
