import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, spyOn, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../Button/Button";
import { Grid } from "../Grid/Grid";
import { Textarea } from "./Textarea";

const meta = {
  title: "Components/Textarea",
  component: Textarea,
  tags: ["autodocs"],
  args: {
    label: "Release notes",
    placeholder: "Summarize user-facing changes…",
  },
  argTypes: {
    resize: { control: "select", options: ["vertical", "none", "both"] },
  },
} satisfies Meta<typeof Textarea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithDescription: Story = {
  args: { description: "Plain text up to 500 characters." },
};
export const WithError: Story = {
  args: { error: "Enter release notes before publishing." },
};
export const Disabled: Story = {
  args: { disabled: true, defaultValue: "Archived release summary." },
};
export const ReadOnly: Story = {
  args: {
    label: "Verification digest",
    readOnly: true,
    resize: "none",
    rows: 3,
    defaultValue: "sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
  },
};
export const ResizeModes: Story = {
  render: (args) => (
    <Grid layout="stack">
      <Textarea {...args} label="Vertical resize" resize="vertical" />
      <Textarea {...args} label="Fixed height" resize="none" rows={3} />
    </Grid>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const vertical = canvas.getByLabelText("Vertical resize");
    const fixed = canvas.getByLabelText("Fixed height");
    expect(vertical.closest(".kb-textarea")).toHaveAttribute("data-resize", "vertical");
    expect(fixed.closest(".kb-textarea")).toHaveAttribute("data-resize", "none");
    await userEvent.type(vertical, "Added form primitives.");
    expect(vertical).toHaveValue("Added form primitives.");
  },
};

const paragraph = "One line\nTwo\nThree\nFour\nFive\nSix\nSeven\nEight";

const AutoGrowDemo = () => {
  const [value, setValue] = useState("");
  return (
    <Grid layout="stack">
      <Textarea label="Uncontrolled" autoGrow rows={2} maxRows={5} />
      <Textarea
        label="Controlled"
        autoGrow
        rows={2}
        maxRows={5}
        value={value}
        onValueChange={setValue}
      />
      <Button onClick={() => setValue(paragraph)}>Insert template</Button>
      <Button onClick={() => setValue("")}>Clear</Button>
      <Textarea label="Prefilled" autoGrow rows={2} defaultValue={paragraph} />
    </Grid>
  );
};

const playAutoGrow: NonNullable<Story["play"]> = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const height = (element: HTMLElement) => element.getBoundingClientRect().height;
  const uncontrolled = canvas.getByLabelText("Uncontrolled");
  const controlled = canvas.getByLabelText("Controlled");
  const prefilled = canvas.getByLabelText("Prefilled");
  const start = height(uncontrolled);

  // Unbounded: every line is visible without scrolling.
  expect(prefilled.scrollHeight - prefilled.clientHeight).toBeLessThanOrEqual(1);
  expect(height(prefilled)).toBeGreaterThan(start * 2);

  await userEvent.type(uncontrolled, "a{Enter}b{Enter}c");
  await waitFor(() => expect(height(uncontrolled)).toBeGreaterThan(start));
  await userEvent.type(uncontrolled, "{Enter}d{Enter}e{Enter}f{Enter}g");
  const capped = height(uncontrolled);
  await userEvent.type(uncontrolled, "{Enter}h{Enter}i");
  expect(height(uncontrolled)).toBe(capped);
  expect(uncontrolled.scrollHeight).toBeGreaterThan(uncontrolled.clientHeight);
  await userEvent.clear(uncontrolled);
  await waitFor(() => expect(height(uncontrolled)).toBe(start));

  await userEvent.click(canvas.getByRole("button", { name: "Insert template" }));
  await waitFor(() => expect(height(controlled)).toBe(capped));
  await userEvent.click(canvas.getByRole("button", { name: "Clear" }));
  await waitFor(() => expect(height(controlled)).toBe(start));
};

export const AutoGrow: Story = {
  render: () => <AutoGrowDemo />,
  play: playAutoGrow,
};

/** Forces the script fallback used by browsers without `field-sizing`. */
export const AutoGrowMeasured: Story = {
  tags: ["!autodocs"],
  beforeEach: () => {
    const supports = spyOn(CSS, "supports").mockReturnValue(false);
    return () => supports.mockRestore();
  },
  render: () => <AutoGrowDemo />,
  play: async (context) => {
    // Turn off the native sizing so only the measured height can move the box.
    for (const control of within(context.canvasElement).getAllByRole("textbox"))
      control.style.fieldSizing = "fixed";
    await playAutoGrow(context);
    const prefilled = within(context.canvasElement).getByLabelText("Prefilled");
    expect(prefilled.style.height).not.toBe("");
    // A narrower control rewraps and is measured again.
    await userEvent.type(prefilled, " and a much longer closing sentence that has to wrap");
    const wide = prefilled.getBoundingClientRect().height;
    prefilled.style.width = "8rem";
    await waitFor(() => expect(prefilled.getBoundingClientRect().height).toBeGreaterThan(wide));
  },
};

const ComposerDemo = () => {
  const [sent, setSent] = useState<string[]>([]);
  return (
    <Grid layout="stack">
      <Textarea
        label="Reply"
        description="Press Command+Enter or Control+Enter to send."
        autoGrow
        rows={1}
        maxRows={6}
        onSubmitShortcut={(value) => setSent((all) => [...all, value])}
      />
      <p role="status">Replies sent: {sent.length}</p>
    </Grid>
  );
};

export const SubmitShortcut: Story = {
  render: () => <ComposerDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const reply = canvas.getByLabelText("Reply");
    expect(reply).toHaveAttribute("aria-keyshortcuts", "Meta+Enter Control+Enter");
    await userEvent.type(reply, "Looks good{Enter}Merging{Shift>}{Enter}{/Shift}now");
    expect(canvas.getByRole("status")).toHaveTextContent("Replies sent: 0");
    const mod = /mac|iphone|ipad|ipod/i.test(navigator.platform) ? "Meta" : "Control";
    await userEvent.keyboard(`{${mod}>}{Enter}{/${mod}}`);
    expect(canvas.getByRole("status")).toHaveTextContent("Replies sent: 1");
    expect(reply).toHaveValue("Looks good\nMerging\nnow");
  },
};

const ScrollEndDemo = () => {
  const [refreshes, setRefreshes] = useState(0);
  return (
    <Grid layout="stack">
      <Button onClick={() => setRefreshes((count) => count + 1)}>Refresh ({refreshes})</Button>
      {/* Without anchoring, as in WebKit, nothing puts a clamped position back. */}
      <section
        aria-label="Thread"
        style={{ blockSize: "12rem", overflow: "auto", overflowAnchor: "none" }}
      >
        <div style={{ blockSize: "20rem" }}>Earlier messages</div>
        <Textarea label="Draft" autoGrow rows={1} />
      </section>
    </Grid>
  );
};

/** Measuring must not move an ancestor that is scrolled to its end. */
export const AutoGrowMeasuredAtScrollEnd: Story = {
  tags: ["!autodocs"],
  beforeEach: () => {
    const supports = spyOn(CSS, "supports").mockReturnValue(false);
    return () => supports.mockRestore();
  },
  render: () => <ScrollEndDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const draft = canvas.getByLabelText("Draft");
    const thread = canvas.getByRole("region", { name: "Thread" });
    draft.style.fieldSizing = "fixed";
    await userEvent.type(draft, "a{Enter}b{Enter}c{Enter}d{Enter}e{Enter}f");
    thread.scrollTop = thread.scrollHeight;
    const end = thread.scrollTop;

    await userEvent.type(draft, "g", { skipClick: true });
    expect(thread.scrollTop).toBe(end);
    await userEvent.click(canvas.getByRole("button", { name: "Refresh (0)" }));
    await canvas.findByRole("button", { name: "Refresh (1)" });
    expect(thread.scrollTop).toBe(end);
  },
};

/** Hand-written markup has no row variable, so the floor falls back to four lines. */
export const AutoGrowPlainMarkup: Story = {
  tags: ["!autodocs"],
  render: () => (
    <div className="kb-textarea" data-autogrow="">
      <textarea className="kb-textarea-control" aria-label="Plain markup" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const control = within(canvasElement).getByLabelText("Plain markup");
    const style = getComputedStyle(control);
    const chrome = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + 2;
    const rows = (control.getBoundingClientRect().height - chrome) / parseFloat(style.lineHeight);
    expect(Math.round(rows)).toBe(4);
  },
};
