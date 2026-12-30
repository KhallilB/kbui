import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { placementStory } from "../../protocol/placement-story";
import { Stepper } from "./Stepper";
import { placement } from "./Stepper.placement";
import stepper, { LongLabels } from "./Stepper.stories";

const meta = { title: "Placement/Stepper", tags: ["!dev", "!autodocs"] } satisfies Meta;
export default meta;

const render = () => <Stepper {...stepper.args} {...LongLabels.args} />;

/** Each track runs from one cap's edge to the next, along their shared centre line. */
async function expectJoinedCaps(items: HTMLElement[]) {
  const caps = items.map((item) =>
    (item.querySelector(".kb-stepper-indicator") as HTMLElement).getBoundingClientRect(),
  );
  const middle = (start: number, end: number) => (start + end) / 2;
  for (const [index, item] of items.slice(0, -1).entries()) {
    const style = getComputedStyle(item, "::before");
    const origin = item.getBoundingClientRect();
    const [x, y, width, height] = [style.left, style.top, style.width, style.height].map(
      Number.parseFloat,
    ) as [number, number, number, number];
    const track = new DOMRect(origin.left + x, origin.top + y, width, height);
    const [a, b] = [caps[index] as DOMRect, caps[index + 1] as DOMRect];
    if (Math.abs(a.left - b.left) > 1) {
      await expect(track.left).toBeCloseTo(a.right, 0);
      await expect(track.right).toBeCloseTo(b.left, 0);
      for (const cap of [a, b])
        await expect(middle(track.top, track.bottom)).toBeCloseTo(middle(cap.top, cap.bottom), 0);
    } else {
      await expect(track.top).toBeCloseTo(a.bottom, 0);
      await expect(track.bottom).toBeCloseTo(b.top, 0);
      for (const cap of [a, b])
        await expect(middle(track.left, track.right)).toBeCloseTo(middle(cap.left, cap.right), 0);
      const line = document.createRange();
      line.selectNodeContents(item.querySelector(".kb-stepper-label") as HTMLElement);
      const first = line.getClientRects()[0] as DOMRect;
      const offset = middle(first.top, first.bottom) - middle(a.top, a.bottom);
      await expect(Math.abs(offset)).toBeLessThanOrEqual(1);
    }
  }
}

// The shared check covers root overflow; this adds clipping inside each step.
function unclipped(story: StoryObj): StoryObj {
  return {
    ...story,
    play: async (context) => {
      await story.play?.(context);
      const items = [...context.canvasElement.querySelectorAll<HTMLElement>(".kb-stepper-item")];
      expect(items.length).toBeGreaterThanOrEqual(2);
      await expectJoinedCaps(items);
      for (const item of items) {
        const bounds = item.getBoundingClientRect();
        for (const selector of [".kb-stepper-step", ".kb-stepper-indicator", ".kb-stepper-label"]) {
          const part = item.querySelector<HTMLElement>(selector);
          if (!part) throw new Error(`Missing ${selector}`);
          const box = part.getBoundingClientRect();
          await expect(part.scrollWidth).toBeLessThanOrEqual(part.clientWidth + 1);
          await expect(box.left).toBeGreaterThanOrEqual(bounds.left - 1);
          await expect(box.right).toBeLessThanOrEqual(bounds.right + 1);
        }
      }
    },
  };
}

export const PlacementCompact = unclipped(placementStory(placement, "compact", render));
export const PlacementMedium = unclipped(placementStory(placement, "medium", render));
export const PlacementWide = unclipped(placementStory(placement, "wide", render));
