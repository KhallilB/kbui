import { type PointerEvent as ReactPointerEvent, type RefObject, useEffect, useRef } from "react";
import { rubberBand, startGesture } from "../../utils/motion/gesture";
import { usePrefersReducedMotion } from "../../utils/motion/usePrefersReducedMotion";

const INTERACTIVE_SELECTOR = "input, textarea, select, button, a, [contenteditable='true']";
const MOBILE_BREAKPOINT = 550;

function hasScrolledAncestor(target: EventTarget | null, boundary: HTMLElement): boolean {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== boundary) {
    if (node.scrollTop > 0) return true;
    node = node.parentElement;
  }
  return boundary.scrollTop > 0;
}

export function useDrawerDismiss(
  ref: RefObject<HTMLElement | null>,
  enabled: boolean,
  onDismiss: () => void,
) {
  const reduced = usePrefersReducedMotion();
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (!enabled || reduced || !event.isPrimary || event.button > 0) return;
    const popup = ref.current;
    if (!popup) return;
    if (event.target instanceof Element && event.target.closest(INTERACTIVE_SELECTOR)) return;

    const view = popup.ownerDocument.defaultView;
    if (!view) return;
    const mobile = view.innerWidth <= MOBILE_BREAKPOINT;
    if (mobile && hasScrolledAncestor(event.target, popup)) return;

    const rect = popup.getBoundingClientRect();
    const axis = mobile ? "y" : "x";
    const rtl = !mobile && view.getComputedStyle(popup).direction === "rtl";
    const direction = rtl ? -1 : 1;
    const travel = Math.max(mobile ? rect.height : rect.width, 160);
    const startCoord = axis === "x" ? event.clientX : event.clientY;
    const pointerId = event.pointerId;
    const gesture = startGesture(
      { axis, direction, travel, slop: 8 },
      { x: event.clientX, y: event.clientY, t: event.timeStamp },
    );

    let dragging = false;
    const backdrop = popup.parentElement?.querySelector<HTMLElement>(".kb-dialog-backdrop") ?? null;

    function applyOffset(px: number, progress: number) {
      if (!popup) return;
      popup.style.transform =
        axis === "x"
          ? `translate3d(${px.toFixed(1)}px, 0, 0)`
          : `translate3d(0, ${px.toFixed(1)}px, 0)`;
      backdrop?.style.setProperty("--_kb-drag-progress", progress.toFixed(3));
    }

    function clearDrag() {
      if (!popup) return;
      popup.removeAttribute("data-dragging");
      popup.style.removeProperty("transform");
      backdrop?.style.removeProperty("--_kb-drag-progress");
      backdrop?.removeAttribute("data-dragging");
    }

    function stop() {
      view?.removeEventListener("pointermove", move, true);
      view?.removeEventListener("pointerup", finish, true);
      view?.removeEventListener("pointercancel", cancel, true);
      cleanupRef.current = null;
    }

    function move(pointer: PointerEvent) {
      if (pointer.pointerId !== pointerId) return;
      const next = gesture.move({ x: pointer.clientX, y: pointer.clientY, t: pointer.timeStamp });
      if (next.kind === "rejected") {
        stop();
        clearDrag();
        return;
      }
      if (next.kind === "dragging") {
        if (!dragging) {
          dragging = true;
          popup?.setAttribute("data-dragging", "");
          backdrop?.setAttribute("data-dragging", "");
        }
        const rawDelta =
          ((axis === "x" ? pointer.clientX : pointer.clientY) - startCoord) * direction;
        const offset = rawDelta >= 0 ? rawDelta : rubberBand(rawDelta, travel);
        const progress = Math.max(0, Math.min(1, rawDelta / travel));
        applyOffset(offset * direction, progress);
      }
    }

    function finish(pointer: PointerEvent) {
      if (pointer.pointerId !== pointerId) return;
      stop();
      const result = gesture.release(pointer.timeStamp);
      clearDrag();
      if (result.kind === "released" && result.commit) {
        onDismiss();
      }
    }

    function cancel(pointer: PointerEvent) {
      if (pointer.pointerId !== pointerId) return;
      stop();
      clearDrag();
    }

    cleanupRef.current?.();
    cleanupRef.current = () => {
      stop();
      clearDrag();
    };
    view.addEventListener("pointermove", move, { capture: true, passive: true });
    view.addEventListener("pointerup", finish, true);
    view.addEventListener("pointercancel", cancel, true);
  }

  return enabled ? { onPointerDown } : {};
}
