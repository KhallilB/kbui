import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { textContrast } from "../../protocol/text-check";
import { Button } from "../Button/Button";
import { Callout } from "./Callout";

/** Sample caller-provided icon; kbui ships none. */
function Alert() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M8 2 15 14H1Z" />
      <path d="M8 6v4M8 12h0" />
    </svg>
  );
}

const tones = ["neutral", "info", "success", "attention", "warning", "danger"] as const;

const meta = {
  title: "Components/Callout",
  component: Callout,
  tags: ["autodocs"],
  args: {
    title: "A file with this name already exists",
    children: "Choose whether to replace the existing file or keep both versions.",
  },
  argTypes: {
    tone: { control: "select", options: tones },
  },
} satisfies Meta<typeof Callout>;

export default meta;
type Story = StoryObj<typeof meta>;

const box = { width: "100%" } as const;

export const Default: Story = {
  render: (args) => (
    <div style={box}>
      <Callout {...args} />
    </div>
  ),
};
export const WithActions: Story = {
  args: { tone: "warning", icon: <Alert /> },
  render: (args) => (
    <div style={box}>
      <Callout
        {...args}
        actions={
          <>
            <Button size="sm">Overwrite</Button>
            <Button size="sm" variant="ghost">
              Skip
            </Button>
          </>
        }
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const icon = canvasElement.querySelector<HTMLElement>(".kb-callout-icon");
    const title = canvasElement.querySelector<HTMLElement>(".kb-callout-title");
    expect(icon).not.toBeNull();
    expect(title).not.toBeNull();
    if (!icon || !title) return;
    expect(getComputedStyle(title).color).toBe(getComputedStyle(icon).color);
  },
};
export const Tones: Story = {
  render: (args) => (
    <div style={{ ...box, display: "grid", gap: 12 }}>
      {tones.map((tone) => (
        <Callout {...args} key={tone} tone={tone} title={tone} />
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const forced = matchMedia("(forced-colors: active)").matches;
    const backgrounds = new Set<string>();
    const borders = new Set<string>();
    const titles = new Set<string>();

    for (const tone of tones) {
      const root = canvasElement.querySelector<HTMLElement>(`.kb-callout[data-tone="${tone}"]`);
      const title = root?.querySelector<HTMLElement>(".kb-callout-title");
      const body = root?.querySelector<HTMLElement>(".kb-callout-body");
      expect(root).not.toBeNull();
      expect(title).not.toBeNull();
      expect(body).not.toBeNull();
      if (!root || !title || !body) continue;

      const rootStyle = getComputedStyle(root);
      const titleStyle = getComputedStyle(title);
      const bodyStyle = getComputedStyle(body);

      if (tone === "attention") {
        expect(textContrast(title)).toBeGreaterThanOrEqual(4.5);
        expect(textContrast(body)).toBeGreaterThanOrEqual(4.5);
      }

      backgrounds.add(rootStyle.backgroundColor);
      borders.add(rootStyle.borderTopColor);
      titles.add(titleStyle.color);

      if (forced || tone === "neutral") {
        expect(titleStyle.color).toBe(bodyStyle.color);
      } else {
        expect(titleStyle.color).not.toBe(bodyStyle.color);
      }
    }

    const paletteSize = forced ? 1 : tones.length;
    expect(backgrounds.size).toBe(paletteSize);
    expect(borders.size).toBe(paletteSize);
    expect(titles.size).toBe(paletteSize);
  },
};
