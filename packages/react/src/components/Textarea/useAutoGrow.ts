import { type RefObject, useCallback, useLayoutEffect, useRef } from "react";

const sizesNatively = () => globalThis.CSS?.supports?.("field-sizing", "content");

/** Sets the height to the content's and returns the value written. */
function fitToContent(element: HTMLTextAreaElement) {
  const { scrollTop } = element;
  const { borderTopWidth, borderBottomWidth } = getComputedStyle(element);
  const border = (parseFloat(borderTopWidth) || 0) + (parseFloat(borderBottomWidth) || 0);
  // Hold the wrapper open so collapsing the control cannot clamp an ancestor's scroll position.
  const wrapper = element.parentElement as HTMLElement;
  const minHeight = wrapper.style.minHeight;
  wrapper.style.minHeight = getComputedStyle(wrapper).height;
  element.style.height = "auto";
  const height = `${element.scrollHeight + border}px`;
  element.style.height = height;
  wrapper.style.minHeight = minHeight;
  element.scrollTop = scrollTop;
  return height;
}

/** Sizes a textarea to its content where the browser lacks `field-sizing: content`. */
export function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, enabled: boolean) {
  const applied = useRef("");
  const measure = useCallback(() => {
    if (ref.current && !sizesNatively()) applied.current = fitToContent(ref.current);
  }, [ref]);

  // No dependency list: any render can change the value, rows or styles.
  useLayoutEffect(() => {
    if (enabled) measure();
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
      // A height the caller set in this same commit is not ours to remove.
      if (element.style.height === applied.current) element.style.height = "";
    };
  }, [enabled, measure, ref]);
}
