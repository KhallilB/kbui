import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { placementStory } from "../../protocol/placement-story";
import { Stepper } from "./Stepper";
import { placement } from "./Stepper.placement";
import stepper, { LongLabels } from "./Stepper.stories";

const meta = { title: "Placement/Stepper", tags: ["!dev", "!autodocs"] } satisfies Meta;
export default meta;

const render = () => <Stepper {...stepper.args} {...LongLabels.args} />;

// The shared check covers root overflow; this adds clipping inside each step.
function unclipped(story: StoryObj): StoryObj {
  return {
    ...story,
    play: async (context) => {
      await story.play?.(context);
      for (const item of context.canvasElement.querySelectorAll<HTMLElement>(".kb-stepper-item")) {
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
