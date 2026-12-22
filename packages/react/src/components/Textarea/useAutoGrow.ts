import { type CSSProperties, type RefObject, useCallback, useLayoutEffect, useRef } from "react";

const sizesNatively = () => globalThis.CSS?.supports?.("field-sizing", "content");

/** Sets the height to the content's. */
function fitToContent(element: HTMLTextAreaElement) {
  const { scrollTop } = element;
  const { borderTopWidth, borderBottomWidth } = getComputedStyle(element);
  const border = (parseFloat(borderTopWidth) || 0) + (parseFloat(borderBottomWidth) || 0);
  // Hold the wrapper open so collapsing the control cannot clamp an ancestor's scroll position.
  const wrapper = element.parentElement as HTMLElement;
  const minHeight = wrapper.style.minHeight;
  wrapper.style.minHeight = getComputedStyle(wrapper).height;
  // A classic scrollbar on the collapsed control would narrow the text and add lines.
  const { overflowY } = element.style;
  element.style.overflowY = "hidden";
  element.style.height = "auto";
  element.style.height = `${element.scrollHeight + border}px`;
  element.style.overflowY = overflowY;
  wrapper.style.minHeight = minHeight;
  element.scrollTop = scrollTop;
}

/** Sizes a textarea to its content where the browser lacks `field-sizing: content`. */
export function useAutoGrow(
  ref: RefObject<HTMLTextAreaElement | null>,
  enabled: boolean,
  callerHeight: CSSProperties["height"],
) {
  const applied = useRef(false);
  const measure = useCallback(() => {
    if (!ref.current || sizesNatively()) return;
    fitToContent(ref.current);
    applied.current = true;
  }, [ref]);

  // No dependency list: any render can change the value, rows or styles.
  useLayoutEffect(() => {
    if (enabled) return measure();
    // React has already written a caller height; only an orphaned one of ours is left to clear.
    if (applied.current && callerHeight === undefined) ref.current?.style.removeProperty("height");
    applied.current = false;
  });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!enabled || !element || sizesNatively()) return;
    let frame = 0;
    let width = element.offsetWidth;
    // Next frame: a reset or rejected controlled edit has landed, and ResizeObserver cannot loop.
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const onInput = () => {
      measure();
      schedule();
    };
    const onReset = (event: Event) => {
      if (event.target === element.form) schedule();
    };
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(() => {
            if (element.offsetWidth === width) return;
            width = element.offsetWidth;
            schedule();
          });
    // Capture on the root: covers `form=` owners and callers that stop propagation.
    const root = element.getRootNode();
    const { fonts } = element.ownerDocument;
    observer?.observe(element);
    element.addEventListener("input", onInput);
    root.addEventListener("reset", onReset, true);
    fonts?.addEventListener("loadingdone", schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      element.removeEventListener("input", onInput);
      root.removeEventListener("reset", onReset, true);
      fonts?.removeEventListener("loadingdone", schedule);
    };
  }, [enabled, measure, ref]);
}
