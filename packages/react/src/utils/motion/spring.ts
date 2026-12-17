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

export const LIFT_ENGAGE = tune(0.22, 0.82);
export const LIFT_PRESS = tune(0.16, 0.68);
export const LIFT_EXHALE = tune(0.48, 0.92);
export const TRACK_ACTIVE = tune(0.18, 0.84);
export const TRACK_RELAX = tune(0.56, 0.94);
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

export function advanceSprings(
  springs: readonly Spring[],
  seconds: number,
  snap: boolean,
): boolean {
  const elapsed = Math.min(1.5, Math.max(0, seconds));
  const steps = Math.max(1, Math.ceil(elapsed * 120));
  const dt = elapsed / steps;
  let moving = false;
  for (const spring of springs) {
    if (!snap && (spring.x !== spring.target || spring.v !== 0)) {
      for (let i = 0; i < steps; i++) {
        spring.v += (-spring.k * (spring.x - spring.target) - spring.c * spring.v) * dt;
        spring.x += spring.v * dt;
      }
      if (Math.abs(spring.x - spring.target) >= 1e-4 || Math.abs(spring.v) >= 1e-4) {
        moving = true;
        continue;
      }
    }
    spring.x = spring.target;
    spring.v = 0;
  }
  return moving;
}
