import { advanceSprings, createSpring, SPRINGS, tune } from "@kb.ui/react/motion";
import { type KeyboardEvent, type PointerEvent, useEffect, useRef } from "react";
import { clamp, snap } from "./math";
import { useStill } from "./Scene";

export interface RulerProps {
  /** Accessible name; the ruler is a slider. */
  label: string;
  value: number;
  onValueChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  /** A labelled tick every this many steps. */
  major?: number;
  pixelsPerStep?: number;
  /** Text under a labelled tick. */
  format?: (value: number) => string;
  /** Height, 0 to 1, of a bar over each step: what you would find if you stopped there. */
  trace?: (value: number) => number;
  /** Spoken value, with its unit. */
  valueText?: string;
  className?: string;
}

/** A scale you drag or flick under a fixed mark. Colours and font come from CSS. */
export function Ruler({
  label,
  value,
  onValueChange,
  min,
  max,
  step = 1,
  major = 5,
  pixelsPerStep = 14,
  format = String,
  trace,
  valueText,
  className,
}: RulerProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useStill();
  const latest = useRef({ value, onValueChange, format, trace, still });
  latest.current = { value, onValueChange, format, trace, still };
  const wake = useRef(() => {});
  const motion = useRef({
    at: createSpring(value, tune(SPRINGS.engage.response, 1)),
    reported: value,
    speed: 0,
    drag: null as null | { x: number; time: number },
  });

  function report(position: number) {
    const next = clamp(snap(position, step), min, max);
    if (next === motion.current.reported) return;
    motion.current.reported = next;
    latest.current.onValueChange(next);
  }
  const reportRef = useRef(report);
  reportRef.current = report;

  useEffect(() => {
    const element = canvas.current;
    const pen = element?.getContext("2d");
    if (!element || !pen) return;
    let request = 0;
    let last = 0;
    let width = 0;
    let height = 0;
    let ratio = 1;

    function draw() {
      if (!element || !pen) return;
      const style = getComputedStyle(element);
      const { x: position } = motion.current.at;
      const long = Number.parseFloat(style.getPropertyValue("--tick-long")) || 14;
      const short = Number.parseFloat(style.getPropertyValue("--tick-short")) || 7;
      const weight = Number.parseFloat(style.getPropertyValue("--tick-weight")) || 1;
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      pen.clearRect(0, 0, width, height);
      pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      pen.textAlign = "center";
      pen.fillStyle = style.color;
      const half = width / 2;
      const { trace } = latest.current;
      // Ticks keep the bottom strip; the bars get whatever height is left.
      const top = trace ? Math.max(0, height - (long + 26)) : 0;
      const from = Math.floor(position / step - half / pixelsPerStep);
      const to = Math.ceil(position / step + half / pixelsPerStep);
      for (let i = from; i <= to; i++) {
        const tick = i * step;
        if (tick < min - 1e-6 || tick > max + 1e-6) continue;
        const x = half + (tick / step - position / step) * pixelsPerStep;
        const fade = clamp(1.6 * (1 - Math.abs(x - half) / half));
        const labelled = i % major === 0;
        if (trace) {
          const tall = clamp(trace(tick)) * (top - 8);
          const near = clamp(1 - Math.abs(tick - position) / step);
          pen.globalAlpha = fade * (0.62 + 0.38 * near);
          pen.fillRect(x - pixelsPerStep * 0.32, top - 6 - tall, pixelsPerStep * 0.64, tall);
        }
        pen.globalAlpha = fade * (labelled ? 1 : 0.55);
        pen.fillRect(x - weight / 2, top, weight, labelled ? long : short);
        if (labelled) pen.fillText(latest.current.format(tick), x, height - 4);
      }
      pen.globalAlpha = 1;
      pen.fillStyle = style.getPropertyValue("--mark") || style.color;
      pen.fillRect(half - 1.5, 0, 3, top + long + 8);
    }

    function tick(now: number) {
      const state = motion.current;
      const seconds = Math.min(0.05, (now - last) / 1000);
      last = now;
      let moving = false;
      if (!state.drag && state.speed) {
        state.at.x += state.speed * seconds;
        state.speed *= Math.exp(-5 * seconds);
        reportRef.current(state.at.x);
        const out = state.at.x < min || state.at.x > max;
        if (out || Math.abs(state.speed) < step * 3 || latest.current.still) {
          state.at.v = state.speed;
          state.speed = 0;
          state.at.target = state.reported;
        }
        moving = true;
      } else if (!state.drag) moving = advanceSprings([state.at], seconds, latest.current.still);
      draw();
      request = moving ? requestAnimationFrame(tick) : 0;
    }
    wake.current = () => {
      if (request) return;
      last = performance.now();
      request = requestAnimationFrame(tick);
    };
    document.fonts.ready.then(() => wake.current());
    const size = new ResizeObserver(() => {
      ratio = Math.min(2, devicePixelRatio || 1);
      width = element.clientWidth;
      height = element.clientHeight;
      element.width = width * ratio;
      element.height = height * ratio;
      draw();
    });
    size.observe(element);
    document.fonts.ready.then(draw);
    return () => {
      size.disconnect();
      cancelAnimationFrame(request);
    };
  }, [min, max, step, major, pixelsPerStep]);

  // Runs on every render, because a new colour or format needs a redraw as much as a new value.
  useEffect(() => {
    const state = motion.current;
    if (value !== state.reported) {
      state.reported = value;
      state.speed = 0;
    }
    if (!state.drag && !state.speed) state.at.target = value;
    wake.current();
  });

  function down(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    motion.current.drag = { x: event.clientX, time: event.timeStamp };
    motion.current.speed = 0;
  }
  function move(event: PointerEvent<HTMLCanvasElement>) {
    const state = motion.current;
    if (!state.drag) return;
    const seconds = Math.max(1, event.timeStamp - state.drag.time) / 1000;
    const travel = (-(event.clientX - state.drag.x) / pixelsPerStep) * step;
    const resist = state.at.x < min || state.at.x > max ? 0.3 : 1;
    state.drag = { x: event.clientX, time: event.timeStamp };
    state.at.x += travel * resist;
    state.at.target = state.at.x;
    state.at.v = 0;
    state.speed += ((travel * resist) / seconds - state.speed) * 0.4;
    report(state.at.x);
    wake.current();
  }
  function up(event: PointerEvent<HTMLCanvasElement>) {
    const state = motion.current;
    if (!state.drag) return;
    // A finger that stopped before lifting did not flick.
    if (event.timeStamp - state.drag.time > 80) state.speed = 0;
    state.drag = null;
    if (still || Math.abs(state.speed) < step * 4) {
      state.speed = 0;
      state.at.target = state.reported;
    }
    wake.current();
  }
  function key(event: KeyboardEvent) {
    const moves: Record<string, number> = {
      ArrowRight: value + step,
      ArrowUp: value + step,
      ArrowLeft: value - step,
      ArrowDown: value - step,
      PageUp: value + step * major,
      PageDown: value - step * major,
      Home: min,
      End: max,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onValueChange(clamp(snap(next, step), min, max));
  }

  return (
    <canvas
      ref={canvas}
      className={["x-ruler", className].filter(Boolean).join(" ")}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
    />
  );
}
