import { useCallback, useEffect, useRef } from "react";

/** One rAF loop that runs only while `step` reports motion; never touches `window` during render. */
export function useFrameLoop(step: (seconds: number) => boolean) {
  const stepRef = useRef(step);
  const frame = useRef<number | null>(null);
  const last = useRef(0);

  useEffect(() => {
    stepRef.current = step;
  });

  const stop = useCallback(() => {
    if (frame.current === null) return;
    cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  const start = useCallback(() => {
    if (frame.current !== null || typeof requestAnimationFrame !== "function") return;
    last.current = performance.now();
    const tick = (now: number) => {
      const seconds = Math.max(0, (now - last.current) / 1000);
      last.current = now;
      frame.current = stepRef.current(seconds) ? requestAnimationFrame(tick) : null;
    };
    frame.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => stop, [stop]);
  return { start, stop };
}
