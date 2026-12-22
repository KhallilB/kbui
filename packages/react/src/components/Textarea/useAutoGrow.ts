import { type RefObject, useLayoutEffect } from "react";

/** Sizes a textarea to its content where the browser lacks `field-sizing: content`. */
export function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, enabled: boolean) {
  // No dependency list: any render can change the value, rows or styles.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!enabled || !element || globalThis.CSS?.supports?.("field-sizing", "content")) return;
    let applied = "";
    let frame = 0;
    let width = element.offsetWidth;
    const measure = () => {
      const { scrollTop } = element;
      const { borderTopWidth, borderBottomWidth } = getComputedStyle(element);
      const border = (parseFloat(borderTopWidth) || 0) + (parseFloat(borderBottomWidth) || 0);
      element.style.height = "auto";
      applied = `${element.scrollHeight + border}px`;
      element.style.height = applied;
      element.scrollTop = scrollTop;
    };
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
    measure();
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
      if (element.style.height === applied) element.style.height = "";
    };
  });
}
