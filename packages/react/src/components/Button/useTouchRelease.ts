import { type DOMAttributes, useRef } from "react";
import { hitTest } from "../../utils/motion/gesture";

export function useTouchRelease(enabled: boolean) {
  const touch = useRef<{ id: number; left: boolean } | null>(null);
  const suppressedClick = useRef<number | null>(null);

  return {
    onPointerDown(event) {
      if (!event.isPrimary || event.pointerType !== "touch") return;
      suppressedClick.current = null;
      touch.current =
        enabled && !event.defaultPrevented ? { id: event.pointerId, left: false } : null;
    },
    onPointerMove(event) {
      const held = touch.current;
      if (held?.id !== event.pointerId || held.left) return;
      held.left = !hitTest(
        event.currentTarget.getBoundingClientRect(),
        event.clientX,
        event.clientY,
        0,
      );
    },
    onPointerUp(event) {
      const held = touch.current;
      if (held?.id !== event.pointerId) return;
      touch.current = null;

      const { currentTarget, clientX, clientY } = event;
      const inside = hitTest(currentTarget.getBoundingClientRect(), clientX, clientY);
      if (inside && !held.left) return;
      suppressedClick.current = held.id;

      // Browsers omit the native click after a long horizontal drag.
      if (
        enabled &&
        inside &&
        !event.defaultPrevented &&
        !currentTarget.matches(":disabled,[aria-disabled=true],[data-disabled]")
      ) {
        currentTarget.click();
      }
    },
    onPointerCancel(event) {
      if (touch.current?.id === event.pointerId) touch.current = null;
    },
    onClickCapture(event) {
      const native = event.nativeEvent;
      if ("pointerId" in native && native.pointerId === suppressedClick.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
  } satisfies DOMAttributes<HTMLButtonElement>;
}
