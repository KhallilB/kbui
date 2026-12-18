import { useEffect, useRef, useState } from "react";
import {
  SPRINGS,
  type SpringName,
  type SpringParams,
  type SpringState,
  stepSpring,
} from "../utils/motion/spring";
import { usePrefersReducedMotion } from "../utils/motion/usePrefersReducedMotion";
import { useFrameLoop } from "./useFrameLoop";

/** Springs toward `target`, keeping velocity on retarget; renders the target at once under reduced motion. */
export function useSpringValue(
  target: number,
  config: SpringParams | SpringName = "engage",
): number {
  const reduced = usePrefersReducedMotion();
  const { response, damping } = typeof config === "string" ? SPRINGS[config] : config;
  const [value, setValue] = useState(target);
  const state = useRef<SpringState>({ value: target, velocity: 0, settled: true });
  const goal = useRef({ target, response, damping });

  const { start, stop } = useFrameLoop((seconds) => {
    const next = stepSpring(state.current, goal.current.target, goal.current, seconds);
    state.current = next;
    setValue(next.value);
    return !next.settled;
  });

  useEffect(() => {
    goal.current = { target, response, damping };
    if (reduced) {
      stop();
      state.current = { value: target, velocity: 0, settled: true };
      setValue(target);
      return;
    }
    const { value, velocity } = state.current;
    if (value !== target || velocity !== 0) start();
  }, [target, response, damping, reduced, start, stop]);

  return reduced ? target : value;
}
