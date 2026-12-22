export type SpringTuning = readonly [stiffness: number, friction: number];

export interface Spring {
  x: number;
  v: number;
  target: number;
  k: number;
  c: number;
}

export function tune(response: number, damping: number): SpringTuning {
  const k = ((2 * Math.PI) / response) ** 2;
  return [k, 2 * damping * Math.sqrt(k)];
}

export type SpringName = "press" | "engage" | "snap" | "settle" | "exhale";

export interface SpringConfig {
  /** Name of the paired `motion.easing.*` and `motion.duration.*` tokens. */
  readonly token: string;
  readonly durationMs: number;
  /** Seconds per undamped oscillation; lower is quicker. */
  readonly response: number;
  /** Damping ratio: below 1 overshoots, 1 is critical; `stepSpring` raises values under 0.05. */
  readonly damping: number;
  /** Undamped natural frequency in Hz (`1 / response`). */
  readonly frequency: number;
}

export type SpringParams = Pick<SpringConfig, "response" | "damping">;

export interface SpringState {
  readonly value: number;
  readonly velocity: number;
  readonly settled: boolean;
}

function preset(name: SpringName, durationMs: number, response: number, damping: number) {
  return Object.freeze({
    token: `spring-${name}`,
    durationMs,
    response,
    damping,
    frequency: 1 / response,
  });
}

export const SPRINGS: Readonly<Record<SpringName, SpringConfig>> = Object.freeze({
  press: preset("press", 320, 0.16, 0.68),
  engage: preset("engage", 360, 0.22, 0.82),
  snap: preset("snap", 400, 0.24, 0.78),
  settle: preset("settle", 480, 0.41, 0.68),
  exhale: preset("exhale", 640, 0.48, 0.92),
});

export const LIFT_ENGAGE = tune(SPRINGS.engage.response, SPRINGS.engage.damping);
export const LIFT_PRESS = tune(SPRINGS.press.response, SPRINGS.press.damping);
export const LIFT_EXHALE = tune(SPRINGS.exhale.response, SPRINGS.exhale.damping);
export const TRACK_ACTIVE = tune(0.28, 0.9);
export const TRACK_RELAX = tune(0.58, 0.94);
export const PRESS_SPRING = tune(0.2, 0.6);
export const CONTACT_SPRING = tune(0.16, 0.8);
export const PROXIMITY_SPRING = tune(0.32, 0.88);
export const THEME_MELT = tune(0.45, 0.9);

export function createSpring(initial: number, [k, c]: SpringTuning): Spring {
  return { x: initial, v: 0, target: initial, k, c };
}

export function setSpringTuning(spring: Spring, [k, c]: SpringTuning): void {
  spring.k = k;
  spring.c = c;
}

const SETTLE_EPSILON = 1e-4;

/** Exact damped-spring solution for offset `x` and velocity `v` after `t` seconds. */
function solve(x: number, v: number, k: number, c: number, t: number): [number, number] {
  if (k <= 0) return [0, 0];
  const omega = Math.sqrt(k);
  const zeta = c / (2 * omega);
  if (zeta < 1 - 1e-6) {
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * omega * t);
    const cos = Math.cos(wd * t);
    const sin = Math.sin(wd * t);
    const b = (v + zeta * omega * x) / wd;
    return [
      decay * (x * cos + b * sin),
      decay * ((wd * b - zeta * omega * x) * cos - (wd * x + zeta * omega * b) * sin),
    ];
  }
  if (zeta <= 1 + 1e-6) {
    const decay = Math.exp(-omega * t);
    const b = v + omega * x;
    return [decay * (x + b * t), decay * (b - omega * (x + b * t))];
  }
  const root = omega * Math.sqrt(zeta * zeta - 1);
  const fast = -zeta * omega - root;
  const slow = -zeta * omega + root;
  const a = (v - fast * x) / (slow - fast);
  const b = x - a;
  const eSlow = Math.exp(slow * t);
  const eFast = Math.exp(fast * t);
  return [a * eSlow + b * eFast, a * slow * eSlow + b * fast * eFast];
}

export function advanceSprings(
  springs: readonly Spring[],
  seconds: number,
  snap: boolean,
): boolean {
  const elapsed = Math.min(1.5, Math.max(0, seconds));
  let moving = false;
  for (const spring of springs) {
    if (!snap && (spring.x !== spring.target || spring.v !== 0)) {
      const [offset, velocity] = solve(
        spring.x - spring.target,
        spring.v,
        spring.k,
        spring.c,
        elapsed,
      );
      spring.x = spring.target + offset;
      spring.v = velocity;
      if (Math.abs(offset) >= SETTLE_EPSILON || Math.abs(velocity) >= SETTLE_EPSILON) {
        moving = true;
        continue;
      }
    }
    spring.x = spring.target;
    spring.v = 0;
  }
  return moving;
}

const MAX_FRAME_SECONDS = 0.1;
// An undamped spring never settles, so its frame loop would never sleep.
const MIN_DAMPING = 0.05;

export function stepSpring(
  state: SpringState,
  target: number,
  { response, damping }: SpringParams,
  dtSeconds: number,
  reducedMotion = false,
): SpringState {
  if (reducedMotion) return { value: target, velocity: 0, settled: true };
  const spring = createSpring(state.value, tune(response, Math.max(MIN_DAMPING, damping)));
  spring.v = state.velocity;
  spring.target = target;
  const seconds = Number.isFinite(dtSeconds) ? Math.min(MAX_FRAME_SECONDS, dtSeconds) : 0;
  const moving = advanceSprings([spring], seconds, false);
  return { value: spring.x, velocity: spring.v, settled: !moving };
}
