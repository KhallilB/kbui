import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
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

function LiveLog() {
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
        onStickChange={setStuck}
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

const gap = (element: HTMLElement) =>
  element.scrollHeight - element.clientHeight - element.scrollTop;
const atBottom = (element: HTMLElement) => waitFor(() => expect(gap(element)).toBeLessThan(2));
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

export const StickToBottom: Story = {
  render: () => <LiveLog />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const region = canvas.getByRole("region", { name: "Live log" });
    const append = canvas.getByRole("button", { name: "Append line" });
    // Rendered only while `onStickChange` last reported false.
    const jump = () => canvas.queryByRole("button", { name: "Jump to latest" });
    await atBottom(region);

    // A rapid stream: one line per frame, faster than a smooth scroll settles.
    let behind = 0;
    for (let count = 0; count < 30; count++) {
      append.click();
      await frame();
      behind = Math.max(behind, gap(region));
      await expect(jump()).toBeNull();
    }
    await expect(behind).toBeLessThan(region.clientHeight / 2);
    await atBottom(region);
    await expect(jump()).toBeNull();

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
    await waitFor(() => expect(jump()).toBeVisible());
    const reading = region.scrollTop;
    append.click();
    await frame();
    await frame();
    await expect(region.scrollTop).toBe(reading);

    await userEvent.click(canvas.getByRole("button", { name: "Jump to latest" }));
    await waitFor(() => expect(jump()).toBeNull());
    await expect(region).toHaveFocus();
    append.click();
    await atBottom(region);

    // A row can land between a jump and its scroll event, whether the reader was far up or barely.
    for (const distance of [80, 10]) {
      region.scrollTop -= distance;
      await waitFor(() => expect(jump()).toBeVisible());
      canvas.getByRole("button", { name: "Jump to latest" }).click();
      append.click();
      await waitFor(() => expect(jump()).toBeNull());
      await atBottom(region);
    }

    // Jumping while a row lands every frame resumes following.
    region.scrollTop -= 80;
    await waitFor(() => expect(jump()).toBeVisible());
    for (let count = 0; count < 30; count++) {
      append.click();
      await frame();
      if (count === 10) canvas.getByRole("button", { name: "Jump to latest" }).click();
    }
    await waitFor(() => expect(jump()).toBeNull());
    await atBottom(region);

    // Hiding an ancestor zeroes every size; it is not the reader scrolling.
    const root = region.parentElement as HTMLElement;
    const settle = async () => {
      await frame();
      await frame();
    };
    region.scrollTop -= 80;
    await waitFor(() => expect(jump()).toBeVisible());
    const place = region.scrollTop;
    root.style.display = "none";
    await settle();
    root.style.display = "";
    await settle();
    await expect(jump()).toBeVisible();
    await expect(region.scrollTop).toBe(place);

    canvas.getByRole("button", { name: "Jump to latest" }).click();
    await waitFor(() => expect(jump()).toBeNull());
    await atBottom(region);
    root.style.display = "none";
    await settle();
    await expect(jump()).toBeNull();
    for (let count = 0; count < 5; count++) append.click();
    await settle();
    root.style.display = "";
    await settle();
    await expect(gap(region)).toBeLessThan(2);
    await expect(jump()).toBeNull();
  },
};
