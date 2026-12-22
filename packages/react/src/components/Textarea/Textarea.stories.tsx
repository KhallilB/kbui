import type { Meta, StoryObj } from "@storybook/react-vite";
import { useId, useRef, useState } from "react";
import { expect, spyOn, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../Button/Button";
import { Grid } from "../Grid/Grid";
import { Inline } from "../Inline/Inline";
import { Kbd } from "../Kbd/Kbd";
import { Panel } from "../Panel/Panel";
import { Stack } from "../Stack/Stack";
import { Text } from "../Text/Text";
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
  const style = getComputedStyle(uncontrolled);
  // maxRows={5}: five lines, both paddings and the hairline border.
  const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  expect(Math.abs(capped - (5 * parseFloat(style.lineHeight) + padding + 2))).toBeLessThan(1);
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

const messageStyles = `
.reply-thread { inline-size: 100%; max-inline-size: 36rem; }
/* Holds the error line, so showing it does not push the send button down. */
.reply-field:not([data-invalid]) {
  padding-block-end: calc(var(--kb-space-1) + var(--kb-text-small-size) * var(--kb-text-leading-body));
}
/* The header seam sits half a panel gap up, so this makes the top inset match the sides. */
.reply-thread .kb-panel-body { padding-block-start: calc(var(--kb-panel-padding) - var(--kb-space-3) / 2); }
.reply-send { margin-inline-start: auto; }
.reply-message {
  inline-size: fit-content;
  max-inline-size: 85%;
  padding: var(--kb-space-2) var(--kb-space-3);
  border-radius: var(--kb-radius-md);
}
/* Side and squared corner say who spoke without colour. */
.reply-message[data-from="priya"] { border-end-start-radius: 0; }
.reply-message[data-from="you"] { margin-inline-start: auto; border-end-end-radius: 0; }
.reply-message p { white-space: pre-wrap; overflow-wrap: anywhere; }
`;

const Message = ({ from, children }: { from: "Priya" | "You"; children: string }) => (
  <li className="reply-message" data-from={from.toLowerCase()} data-kb-surface="flat">
    <Stack gap="none">
      <Text size="sm">
        <strong>{from}</strong>
      </Text>
      <Text>{children}</Text>
    </Stack>
  </li>
);

const ComposerDemo = () => {
  const [draft, setDraft] = useState("");
  const [sent, setSent] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const field = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const hintId = useId();
  return (
    <Panel className="reply-thread" aria-labelledby={titleId}>
      <style>{messageStyles}</style>
      <Panel.Header>
        <h3 id={titleId}>Release notes</h3>
        <Panel.Toolbar>
          {sent.length > 0 && (
            <Text as="span" size="sm" tone="muted">
              Replies sent: {sent.length}
            </Text>
          )}
        </Panel.Toolbar>
      </Panel.Header>
      <Panel.Body>
        <Stack gap="lg">
          <Stack as="ul" gap="sm" aria-label="Messages">
            <Message from="Priya">Can the release notes go out today?</Message>
            {sent.map((reply, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: Replies are append-only.
              <Message from="You" key={index}>
                {reply}
              </Message>
            ))}
          </Stack>
          <Stack
            as="form"
            gap="sm"
            onSubmit={(event) => {
              event.preventDefault();
              field.current?.focus();
              if (!draft.trim()) return setError("Write a reply before sending.");
              setSent((all) => [...all, draft.trim()]);
              setDraft("");
            }}
          >
            <Textarea
              ref={field}
              className="reply-field"
              label="Reply to Priya"
              aria-describedby={hintId}
              rows={2}
              autoGrow
              maxRows={6}
              value={draft}
              error={error}
              onValueChange={(value) => {
                setDraft(value);
                setError(undefined);
              }}
              onSubmitShortcut={(_, event) => event.currentTarget.form?.requestSubmit()}
            />
            <Inline justify="between">
              <Text id={hintId} size="sm" tone="muted">
                <Kbd size="sm" keys={["⌘", "Enter"]} label="Command Enter" /> or{" "}
                <Kbd size="sm" keys={["Ctrl", "Enter"]} label="Control Enter" /> to send
              </Text>
              <Button type="submit" className="reply-send">
                Send reply
              </Button>
            </Inline>
            <Text className="kb-sr-only" role="status">
              {error ?? (sent.length > 0 && `Replies sent: ${sent.length}`)}
            </Text>
          </Stack>
        </Stack>
      </Panel.Body>
    </Panel>
  );
};

/** Reply to a message with the send button or the keyboard shortcut. */
export const Composer: Story = {
  render: () => <ComposerDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const reply = canvas.getByLabelText("Reply to Priya");
    const send = canvas.getByRole("button", { name: "Send reply" });
    const replies = within(canvas.getByRole("list", { name: "Messages" }));
    const height = () => reply.getBoundingClientRect().height;
    const start = height();
    const mod = /mac|iphone|ipad|ipod/i.test(navigator.platform) ? "Meta" : "Control";
    const shortcut = `{${mod}>}{Enter}{/${mod}}`;

    // Distance from the field's top, so page scrolling cannot hide a shift.
    const sendOffset = () => send.getBoundingClientRect().top - reply.getBoundingClientRect().top;
    const resting = sendOffset();

    await userEvent.click(send);
    expect(reply).toHaveAttribute("aria-invalid", "true");
    // The error uses space already held for it, so the send button stays put.
    expect(Math.abs(sendOffset() - resting)).toBeLessThan(1);
    expect(reply).toHaveFocus();
    await userEvent.keyboard("   ");
    expect(canvas.getByRole("status")).toBeEmptyDOMElement();
    // Focus is already in the field, so only the status can announce this rejection.
    await userEvent.keyboard(shortcut);
    expect(canvas.getByRole("status")).toHaveTextContent("Write a reply before sending.");
    expect(replies.getAllByRole("listitem")).toHaveLength(1);

    await userEvent.clear(reply);
    await userEvent.type(
      reply,
      "Yes, this afternoon.{Enter}I am checking the links first.{Shift>}{Enter}{/Shift}Anything to add?",
    );
    expect(reply).not.toHaveAttribute("aria-invalid", "true");
    expect(replies.getAllByRole("listitem")).toHaveLength(1);
    await waitFor(() => expect(height()).toBeGreaterThan(start));
    await userEvent.click(send);
    expect(replies.getAllByRole("listitem")).toHaveLength(2);
    expect(reply).toHaveValue("");
    expect(reply).toHaveFocus();
    await waitFor(() => expect(height()).toBe(start));

    await userEvent.keyboard(`They are live now.${shortcut}`);
    expect(replies.getAllByRole("listitem")).toHaveLength(3);
    expect(canvas.getByRole("status")).toHaveTextContent("Replies sent: 2");
    expect(reply).toHaveValue("");
    expect(reply).toHaveFocus();
    await waitFor(() => expect(height()).toBe(start));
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
