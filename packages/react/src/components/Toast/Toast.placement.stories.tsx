import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { expect, waitFor } from "storybook/test";
import { placementStory } from "../../protocol/placement-story";
import { Toast, useToastManager } from "./Toast";
import { placement } from "./Toast.placement";

const meta = { title: "Placement/Toast", tags: ["!dev", "!autodocs"] } satisfies Meta;
export default meta;

function Messages() {
  const { add } = useToastManager();
  React.useEffect(() => {
    add({ id: "saved", title: "Changes saved", type: "success", timeout: 0 });
    add({
      id: "archived",
      title: "Project archived",
      description: "You can restore it from the archive.",
      timeout: 0,
      actionProps: { children: "Undo" },
    });
  }, [add]);
  return <Toast.Viewport placement="inline" />;
}

const render = () => (
  <Toast.Provider>
    <Messages />
  </Toast.Provider>
);

export const PlacementCompact = placementStory(placement, "compact", render);
export const PlacementMedium = placementStory(placement, "medium", render);
const wide = placementStory(placement, "wide", render);
export const PlacementWide: StoryObj = {
  ...wide,
  play: async (context) => {
    const viewport = context.canvasElement.ownerDocument.querySelector(".kb-toast-viewport");
    if (!viewport) throw new Error("Missing toast viewport");
    await waitFor(() => {
      const toasts = [...viewport.querySelectorAll(".kb-toast")];
      const buttons = [...viewport.querySelectorAll(".kb-toast-close")];
      const phases = toasts.flatMap((item) =>
        item.getAnimations().map((animation) => animation.playState),
      );
      const bounds = buttons.map((button) => button.getBoundingClientRect());
      const state = JSON.stringify({
        viewport: viewport.getBoundingClientRect(),
        stack: toasts.map((item) => item.getBoundingClientRect()),
        phases,
        bounds,
      });
      expect(phases, state).not.toContain("running");
      expect(buttons, state).toHaveLength(2);
      const [first, second] = bounds;
      if (!first || !second) throw new Error(state);
      expect(first.bottom, state).toBeLessThanOrEqual(second.top);
      for (const button of buttons) {
        const { x, y, width, height } = button.getBoundingClientRect();
        const target = document.elementFromPoint(x + width / 2, y + height / 2);
        expect(button.contains(target), state).toBe(true);
      }
    });
    await wide.play?.(context);
  },
};
