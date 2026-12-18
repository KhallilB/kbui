type Axis = "x" | "y";

export interface GestureSample {
  x: number;
  y: number;
  t: number;
}

export interface GestureSpec {
  axis: Axis;
  direction: 1 | -1;
  travel: number;
  slop: number;
}

export type GestureState =
  | { kind: "undecided" }
  | { kind: "rejected" }
  | { kind: "dragging"; progress: number }
  | { kind: "released"; commit: boolean; velocity: number };

const WINDOW_MS = 100;
const LOCK_RATIO = 1.2;

export function trailingSlope(
  points: readonly { t: number; v: number }[],
  end: number,
  windowMs = WINDOW_MS,
): number {
  const recent = points.filter(({ t }) => t >= end - windowMs && t <= end);
  if (recent.length < 2) return 0;
  let sumTime = 0;
  let sumValue = 0;
  for (const { t, v } of recent) {
    sumTime += (t - end) / 1000;
    sumValue += v;
  }
  const meanTime = sumTime / recent.length;
  const meanValue = sumValue / recent.length;
  let covariance = 0;
  let variance = 0;
  for (const { t, v } of recent) {
    const time = (t - end) / 1000 - meanTime;
    covariance += time * (v - meanValue);
    variance += time ** 2;
  }
  return variance === 0 ? 0 : covariance / variance;
}

export function startGesture({ axis, direction, travel, slop }: GestureSpec, first: GestureSample) {
  const samples = [{ t: first.t, v: 0 }];
  let state: GestureState = { kind: "undecided" };
  return {
    move(sample: GestureSample): GestureState {
      if (state.kind === "released" || state.kind === "rejected") return state;
      const raw = ((sample[axis] - first[axis]) * direction) / travel;
      while (samples[0] && samples[0].t < sample.t - WINDOW_MS) samples.shift();
      samples.push({ t: sample.t, v: raw });
      if (state.kind === "undecided") {
        const along = Math.abs(sample[axis] - first[axis]);
        const other = axis === "x" ? "y" : "x";
        const across = Math.abs(sample[other] - first[other]);
        if (Math.max(along, across) <= slop) return state;
        if (across >= LOCK_RATIO * along) {
          state = { kind: "rejected" };
          return state;
        }
        if (along < LOCK_RATIO * across) return state;
      }
      state = { kind: "dragging", progress: Math.min(1, Math.max(0, raw)) };
      return state;
    },
    release(t: number): GestureState {
      if (state.kind === "released") return state;
      const velocity = state.kind === "dragging" ? trailingSlope(samples, t) : 0;
      const commit =
        state.kind === "dragging" &&
        (velocity > 1.5 || (velocity >= -0.5 && state.progress > 0.35));
      state = { kind: "released", commit, velocity };
      return state;
    },
  };
}

export function rubberBand(offset: number, dimension: number, constant = 0.55): number {
  if (dimension <= 0) return 0;
  const distance = constant * Math.abs(offset);
  return (Math.sign(offset) * dimension * distance) / (dimension + distance);
}

export function hitTest(
  rect: Pick<DOMRectReadOnly, "left" | "top" | "right" | "bottom">,
  x: number,
  y: number,
  forgiveness = 4,
): boolean {
  return (
    x >= rect.left - forgiveness &&
    x <= rect.right + forgiveness &&
    y >= rect.top - forgiveness &&
    y <= rect.bottom + forgiveness
  );
}
