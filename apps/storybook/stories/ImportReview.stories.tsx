import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, waitFor, within } from "storybook/test";
import { ImportReview } from "../recipes/ImportReview";

const meta = {
  title: "Validation/Import review",
  beforeEach: () => {
    sessionStorage.removeItem("kbui-import-test");
  },
  render: function Fixture() {
    const [version, setVersion] = useState(0);
    return (
      <>
        <ImportReview key={version} storageKey="kbui-import-test" />
        <button type="button" onClick={() => setVersion(version + 1)}>
          Remount
        </button>
      </>
    );
  },
} satisfies Meta;
export default meta;

export const RecoverMapping: StoryObj<typeof meta> = {
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const click = (name: string) => userEvent.click(canvas.getByRole("button", { name }));
    const field = (name: string) => canvas.getByRole("combobox", { name });
    async function select(key: string) {
      await userEvent.keyboard("{ArrowDown}");
      const list = await canvas.findByRole("listbox");
      await waitFor(() => expect(list.contains(document.activeElement)).toBe(true));
      await userEvent.keyboard(`${key}{Enter}`);
      await waitFor(() => expect(canvas.queryByRole("listbox")).toBeNull());
    }
    field("Price column").focus();
    await select("{End}");
    await click("Save mapping");
    await expect(canvas.getByRole("alert")).toHaveFocus();
    await expect(field("Currency")).toHaveAccessibleDescription(/currency/i);
    await userEvent.tab();
    await expect(canvas.getByRole("link", { name: /currency/i })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(field("Currency")).toHaveFocus();
    await select("{Home}");
    await expect(canvas.queryByRole("alert")).toBeNull();
    await expect(field("Price column")).toHaveTextContent("Sale");
    await expect(canvas.getByText(/Notebook · 4.50 USD/)).toBeVisible();
    await click("Save mapping");
    const saved = () => canvas.getByRole("status", { name: "Last saved mapping" });
    await expect(saved()).toHaveTextContent("Sale · USD");
    await expect(saved()).toHaveFocus();
    field("Currency").focus();
    await select("{End}");
    await click("Simulate failed save");
    await expect(canvas.getByRole("alert")).toHaveTextContent(/failed/i);
    await expect(canvas.getByRole("button", { name: "Retry save" })).toHaveFocus();
    await click("Remount");
    await expect(saved()).toHaveTextContent("Sale · USD");
    await expect(canvas.getByText(/Notebook · 4.50 EUR/)).toBeVisible();
    await click("Retry save");
    await expect(saved()).toHaveTextContent("Sale · EUR");
    await expect(canvas.queryByRole("alert")).toBeNull();
    await expect(canvas.getByRole("button", { name: "Save mapping" })).toBeDisabled();
  },
};

export const CorrectBothFields: StoryObj<typeof meta> = {
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Remove catalog-prices.csv" }));
    await userEvent.click(canvas.getByRole("button", { name: "Save mapping" }));
    await expect(canvas.getByRole("alert", { name: "There is a problem" })).toHaveFocus();
    await userEvent.tab();
    await expect(canvas.getByRole("link", { name: /CSV/i })).toHaveFocus();
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    await expect(canvas.getByRole("combobox", { name: "Currency" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    const list = await canvas.findByRole("listbox");
    await waitFor(() => expect(list.contains(document.activeElement)).toBe(true));
    await userEvent.keyboard("{Home}{Enter}");
    await waitFor(() => expect(canvas.queryByRole("listbox")).toBeNull());
    await expect(canvas.queryByRole("link", { name: /currency/i })).toBeNull();
    const fileLink = canvas.getByRole("link", { name: /CSV/i });
    fileLink.focus();
    await userEvent.keyboard("{Enter}");
    const trigger = canvas.getByRole("button", { name: "Price list Choose file" });
    await expect(trigger).toHaveFocus();
    await expect(trigger).toHaveAccessibleDescription(/Choose a CSV file/i);
    const picker = canvasElement.querySelector<HTMLInputElement>('input[type="file"]');
    if (!picker) throw new Error("Missing file picker");
    await userEvent.upload(picker, new File(["sample"], "prices.csv", { type: "text/csv" }));
    await expect(canvas.queryByRole("alert")).toBeNull();
    await expect(canvas.getByRole("combobox", { name: "Currency" })).toHaveTextContent("USD");
  },
};
