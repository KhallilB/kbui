import {
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  advanceSprings,
  createSpring,
  setSpringTuning,
  TRACK_ACTIVE,
  TRACK_RELAX,
} from "../utils/motion/spring";
import { usePrefersReducedMotion } from "../utils/motion/usePrefersReducedMotion";
import { useFrameLoop } from "./useFrameLoop";

export interface PointerLightOptions {
  disabled?: boolean | undefined;
}

export interface PointerLightHandlers {
  onPointerEnter: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerLeave: () => void;
  onPointerCancel: () => void;
}

export interface PointerLight {
  /** Smoothed pointer position across the element, 0 (left) to 1 (right). */
  x: number;
  /** Smoothed pointer position down the element, 0 (top) to 1 (bottom). */
  y: number;
  active: boolean;
  handlers: PointerLightHandlers;
}

interface Point {
  x: number;
  y: number;
}

const CENTER: Point = Object.freeze({ x: 0.5, y: 0.5 });

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

function normalize(element: HTMLElement | null, clientX: number, clientY: number): Point {
  if (!element) return CENTER;
  const { left, top, width, height } = element.getBoundingClientRect();
  return {
    x: width > 0 ? clamp01((clientX - left) / width) : 0.5,
    y: height > 0 ? clamp01((clientY - top) / height) : 0.5,
  };
}

/** Pointer position over `ref`, eased by the resin tracking springs; centered under reduced motion. */
export function usePointerLight(
  ref: RefObject<HTMLElement | null>,
  options: PointerLightOptions = {},
): PointerLight {
  const disabled = options.disabled ?? false;
  const still = usePrefersReducedMotion() || disabled;
  const mode = useRef({ disabled, still });
  const [springs] = useState(
    () => [createSpring(0.5, TRACK_RELAX), createSpring(0.5, TRACK_RELAX)] as const,
  );
  const [position, setPosition] = useState(CENTER);
  const [hovered, setHovered] = useState(false);

  const { start, stop } = useFrameLoop((seconds) => {
    const [x, y] = springs;
    const moving = advanceSprings([x, y], seconds, false);
    setPosition({ x: x.x, y: y.x });
    return moving;
  });

  const aim = useCallback(
    (point: Point | null) => {
      const [x, y] = springs;
      const tuning = point ? TRACK_ACTIVE : TRACK_RELAX;
      setSpringTuning(x, tuning);
      setSpringTuning(y, tuning);
      const goal = point && !mode.current.still ? point : CENTER;
      x.target = goal.x;
      y.target = goal.y;
      if (!mode.current.still) {
        start();
        return;
      }
      stop();
      advanceSprings([x, y], 0, true);
      setPosition(CENTER);
    },
    [springs, start, stop],
  );

  useEffect(() => {
    mode.current = { disabled, still };
    if (disabled) setHovered(false);
    if (still) aim(null);
  }, [disabled, still, aim]);

  const handlers = useMemo<PointerLightHandlers>(() => {
    const track = (event: ReactPointerEvent<HTMLElement>) => {
      if (mode.current.disabled) return;
      setHovered(true);
      aim(normalize(ref.current, event.clientX, event.clientY));
    };
    const leave = () => {
      setHovered(false);
      aim(null);
    };
    return {
      onPointerEnter: track,
      onPointerMove: track,
      onPointerLeave: leave,
      onPointerCancel: leave,
    };
  }, [aim, ref]);

  return { x: position.x, y: position.y, active: hovered && !disabled, handlers };
}
