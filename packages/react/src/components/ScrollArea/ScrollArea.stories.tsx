import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../Button/Button";
import { ScrollArea } from "./ScrollArea";

const lines = Array.from({ length: 40 }, (_, i) => `line ${i + 1}: compiling package ${i % 7}`);

const meta = {
  title: "Components/ScrollArea",
  component: ScrollArea,
  tags: ["autodocs"],
  args: {
    label: "Output",
    maxHeight: "12rem",
    children: (
      <pre style={{ margin: 0, fontFamily: "var(--kb-font-mono)", fontSize: 12 }}>
        {lines.join("\n")}
      </pre>
    ),
  },
} satisfies Meta<typeof ScrollArea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div style={{ width: "100%" }}>
      <ScrollArea {...args} />
    </div>
  ),
};

function LiveLog({ onStickChange }: { onStickChange?: ((stuck: boolean) => void) | undefined }) {
  const root = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState(lines);
  const [stuck, setStuck] = useState(true);

  function append() {
    setRows((current) => [...current, `line ${current.length + 1}: done`]);
  }
  function jumpToLatest() {
    const region = root.current?.querySelector<HTMLElement>('[role="region"]');
    if (!region) return;
    region.scrollTop = region.scrollHeight;
    region.focus({ preventScroll: true });
  }

  return (
    <div style={{ width: "100%", display: "grid", gap: 8, justifyItems: "start" }}>
      <ScrollArea
        ref={root}
        label="Live log"
        maxHeight="12rem"
        stickToBottom
        onStickChange={(next) => {
          setStuck(next);
          onStickChange?.(next);
        }}
        style={{ width: "100%" }}
      >
        {rows.map((row) => (
          <div key={row}>{row}</div>
        ))}
      </ScrollArea>
      <Button onClick={append}>Append line</Button>
      {stuck ? null : <Button onClick={jumpToLatest}>Jump to latest</Button>}
    </div>
  );
}

const stickChange = fn();
const gap = (element: HTMLElement) =>
  element.scrollHeight - element.clientHeight - element.scrollTop;
const atBottom = (element: HTMLElement) => waitFor(() => expect(gap(element)).toBeLessThan(2));
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

export const StickToBottom: Story = {
  render: () => <LiveLog onStickChange={stickChange} />,
  play: async ({ canvasElement }) => {
    stickChange.mockClear();
    const canvas = within(canvasElement);
    const region = canvas.getByRole("region", { name: "Live log" });
    const append = canvas.getByRole("button", { name: "Append line" });
    await atBottom(region);

    // A rapid stream: one line per frame, faster than a smooth scroll settles.
    let behind = 0;
    for (let count = 0; count < 30; count++) {
      append.click();
      await frame();
      behind = Math.max(behind, gap(region));
    }
    await expect(behind).toBeLessThan(region.clientHeight / 2);
    await atBottom(region);
    await expect(stickChange).not.toHaveBeenCalled();

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      append.click();
      await frame();
      await frame();
      await expect(gap(region)).toBeLessThan(2);
    }

    await userEvent.click(append);
    await atBottom(region);
    await expect(append).toHaveFocus();

    // Scrolling up while a follow is in flight must win.
    append.click();
    await frame();
    region.scrollTop -= 80;
    await waitFor(() => expect(stickChange.mock.calls).toEqual([[false]]));
    const reading = region.scrollTop;
    append.click();
    await frame();
    await frame();
    await expect(region.scrollTop).toBe(reading);

    await userEvent.click(canvas.getByRole("button", { name: "Jump to latest" }));
    await waitFor(() => expect(stickChange.mock.calls).toEqual([[false], [true]]));
    append.click();
    await atBottom(region);
  },
};
