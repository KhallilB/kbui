import { type PointerEvent as ReactPointerEvent, type RefObject, useEffect, useRef } from "react";
import { rubberBand, startGesture, trailingSlope } from "../../utils/motion/gesture";
import { SPRINGS, type SpringState, stepSpring } from "../../utils/motion/spring";
import { usePrefersReducedMotion } from "../../utils/motion/usePrefersReducedMotion";

export type ToastSwipeDirection = "left" | "right";

const INTERACTIVE_SELECTOR = "input, textarea, select, button, a, [contenteditable='true']";
// Per-millisecond momentum decay; the projection is where a free flick would come to rest.
const DECELERATION = 0.998;
const COMMIT_RATIO = 0.5;
const VELOCITY_WINDOW_MS = 100;

export function projectSwipe(offset: number, velocity: number): number {
  return offset + ((velocity / 1000) * DECELERATION) / (1 - DECELERATION);
}

export function swipeOffset(
  delta: number,
  width: number,
  directions: readonly ToastSwipeDirection[],
): number {
  const side: ToastSwipeDirection = delta >= 0 ? "right" : "left";
  return directions.includes(side) ? delta : rubberBand(delta, width);
}

export function resolveSwipe(
  offset: number,
  velocity: number,
  width: number,
  directions: readonly ToastSwipeDirection[],
): ToastSwipeDirection | null {
  const projected = projectSwipe(offset, velocity);
  // A release that flings back across the start is a change of mind.
  if (offset !== 0 && Math.sign(projected) !== Math.sign(offset)) return null;
  if (Math.abs(projected) < width * COMMIT_RATIO) return null;
  const side: ToastSwipeDirection = projected > 0 ? "right" : "left";
  return directions.includes(side) ? side : null;
}

export function useToastSwipe(
  ref: RefObject<HTMLElement | null>,
  directions: readonly ToastSwipeDirection[],
  onDismiss: () => void,
) {
  const reduced = usePrefersReducedMotion();
  const listenersRef = useRef<(() => void) | null>(null);
  // Stops a running snap-back and returns where it was, so a new grab continues from there.
  const springRef = useRef<(() => number) | null>(null);

  useEffect(
    () => () => {
      listenersRef.current?.();
      springRef.current?.();
    },
    [],
  );

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (reduced || directions.length === 0 || !event.isPrimary || event.button > 0) return;
    const toast = ref.current;
    const view = toast?.ownerDocument.defaultView;
    if (!toast || !view || toast.hasAttribute("data-kb-swipe-out")) return;
    if (event.target instanceof Element && event.target.closest(INTERACTIVE_SELECTOR)) return;

    listenersRef.current?.();
    const element = toast;
    const base = springRef.current?.() ?? 0;
    springRef.current = null;
    const width = Math.max(element.getBoundingClientRect().width, 1);
    const start = { x: event.clientX, y: event.clientY, t: event.timeStamp };
    const gesture = startGesture({ axis: "x", direction: 1, travel: width, slop: 8 }, start);
    const samples: { t: number; v: number }[] = [{ t: start.t, v: base }];
    const pointerId = event.pointerId;
    let offset = base;

    function paint(value: number) {
      element.style.setProperty("--_kb-swipe-x", `${value.toFixed(1)}px`);
    }
    function clear() {
      element.removeAttribute("data-kb-swiping");
      element.style.removeProperty("--_kb-swipe-x");
    }
    function detach() {
      view?.removeEventListener("pointermove", move, true);
      view?.removeEventListener("pointerup", finish, true);
      view?.removeEventListener("pointercancel", cancel, true);
      listenersRef.current = null;
    }
    function settle(velocity: number) {
      let state: SpringState = { value: offset, velocity, settled: false };
      let last = view?.performance.now() ?? 0;
      let frame = 0;
      const step = (now: number) => {
        state = stepSpring(state, 0, SPRINGS.snap, (now - last) / 1000);
        last = now;
        if (state.settled) {
          springRef.current = null;
          clear();
          return;
        }
        paint(state.value);
        frame = view?.requestAnimationFrame(step) ?? 0;
      };
      frame = view?.requestAnimationFrame(step) ?? 0;
      springRef.current = () => {
        view?.cancelAnimationFrame(frame);
        return state.value;
      };
    }
    // Releasing a message that is still displaced always returns it to rest.
    function release(velocity: number) {
      if (element.hasAttribute("data-kb-swiping")) settle(velocity);
    }

    // A timeout or close control can end the message under the finger; its exit wins.
    function exiting() {
      if (!element.hasAttribute("data-ending-style")) return false;
      detach();
      clear();
      return true;
    }

    function move(pointer: PointerEvent) {
      if (pointer.pointerId !== pointerId || exiting()) return;
      const state = gesture.move({ x: pointer.clientX, y: pointer.clientY, t: pointer.timeStamp });
      if (state.kind === "rejected") {
        detach();
        release(0);
        return;
      }
      if (state.kind !== "dragging") return;
      if (!element.hasAttribute("data-kb-swiping")) {
        element.setAttribute("data-kb-swiping", "");
        view?.getSelection()?.removeAllRanges();
      }
      offset = swipeOffset(base + pointer.clientX - start.x, width, directions);
      while (samples[0] && samples[0].t < pointer.timeStamp - VELOCITY_WINDOW_MS) samples.shift();
      samples.push({ t: pointer.timeStamp, v: offset });
      paint(offset);
    }

    function finish(pointer: PointerEvent) {
      if (pointer.pointerId !== pointerId || exiting()) return;
      detach();
      if (!element.hasAttribute("data-kb-swiping")) return;
      const velocity = trailingSlope(samples, pointer.timeStamp);
      const side = resolveSwipe(offset, velocity, width, directions);
      if (side) {
        element.removeAttribute("data-kb-swiping");
        element.setAttribute("data-kb-swipe-out", side);
        onDismiss();
        return;
      }
      settle(velocity);
    }

    function cancel(pointer: PointerEvent) {
      if (pointer.pointerId !== pointerId || exiting()) return;
      detach();
      release(0);
    }

    listenersRef.current = () => {
      detach();
      clear();
    };
    view.addEventListener("pointermove", move, { capture: true, passive: true });
    view.addEventListener("pointerup", finish, true);
    view.addEventListener("pointercancel", cancel, true);
  }

  return { onPointerDown };
}
