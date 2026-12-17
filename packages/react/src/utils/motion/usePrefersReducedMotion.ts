import { useEffect, useState } from "react";

export function usePrefersReducedMotion(view?: Window | null): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const browser = view === undefined ? globalThis.window : view;
    const motion = browser?.matchMedia?.("(prefers-reduced-motion: reduce)");
    const colors = browser?.matchMedia?.("(forced-colors: active)");
    function update() {
      setReduced(Boolean(motion?.matches || colors?.matches));
    }
    update();
    motion?.addEventListener("change", update);
    colors?.addEventListener("change", update);
    return () => {
      motion?.removeEventListener("change", update);
      colors?.removeEventListener("change", update);
    };
  }, [view]);
  return reduced;
}
