import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { placementStory } from "../../protocol/placement-story";
import { Stepper } from "./Stepper";
import { placement } from "./Stepper.placement";
import stepper, { LongLabels } from "./Stepper.stories";

const meta = { title: "Placement/Stepper", tags: ["!dev", "!autodocs"] } satisfies Meta;
export default meta;

const render = () => <Stepper {...stepper.args} {...LongLabels.args} />;

/** The track spans exactly the space between neighbouring caps, in a row or a column. */
async function expectJoinedCaps(items: HTMLElement[]) {
  const caps = items.map((item) =>
    (item.querySelector(".kb-stepper-indicator") as HTMLElement).getBoundingClientRect(),
  );
  for (const [index, item] of items.slice(0, -1).entries()) {
    const track = getComputedStyle(item, "::before");
    const [a, b] = [caps[index] as DOMRect, caps[index + 1] as DOMRect];
    const row = Math.abs(a.left - b.left) > 1;
    await expect(row ? b.top - a.top : b.left - a.left).toBeCloseTo(0, 0);
    await expect(
      row ? Math.max(a.left, b.left) - Math.min(a.right, b.right) : b.top - a.bottom,
    ).toBeCloseTo(Number.parseFloat(row ? track.width : track.height), 0);
  }
}

// The shared check covers root overflow; this adds clipping inside each step.
function unclipped(story: StoryObj): StoryObj {
  return {
    ...story,
    play: async (context) => {
      await story.play?.(context);
      const items = [...context.canvasElement.querySelectorAll<HTMLElement>(".kb-stepper-item")];
      await expectJoinedCaps(items);
      for (const item of items) {
        const bounds = item.getBoundingClientRect();
        for (const part of item.querySelectorAll<HTMLElement>(
          ".kb-stepper-step, .kb-stepper-indicator, .kb-stepper-label",
        )) {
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
