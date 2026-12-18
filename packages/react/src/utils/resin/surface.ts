import {
  advanceSprings,
  CONTACT_SPRING,
  createSpring,
  LIFT_ENGAGE,
  LIFT_EXHALE,
  LIFT_PRESS,
  PRESS_SPRING,
  PROXIMITY_SPRING,
  setSpringTuning,
  THEME_MELT,
  TRACK_ACTIVE,
  TRACK_RELAX,
} from "../motion/spring";
import type { ResinPaint } from "./renderer";
import type { ResinMaterial } from "./shaders";

export type ResinMode = "css" | "webgl";
export interface ResinSurfaceOptions {
  material: ResinMaterial;
  radius?: number | undefined;
  core?: readonly [red: number, green: number, blue: number] | undefined;
  dockOffset?: readonly [x: number, y: number] | undefined;
  disabled?: boolean | undefined;
}

type Point = readonly [number, number];
interface Wave {
  point: Point;
  age: number;
  energy: number;
}

const depths = {
  subtle: {
    lifts: [2, 2.5, 0.5],
    flushLifts: [0, 1, -0.77],
    dispersion: 0.16,
    energy: 0.55,
    persist: 1.7,
  },
  standard: {
    lifts: [2.6, 3.4, 0.6],
    flushLifts: [0, 1.3, -1],
    dispersion: 0.28,
    energy: 1,
    persist: 2.2,
  },
  expressive: {
    lifts: [3.6, 4.5, 0.8],
    flushLifts: [0, 1.79, -1.38],
    dispersion: 0.4,
    energy: 1.25,
    persist: 2.6,
  },
} as const;

const center: Point = [0.5, 0.5];

function readCore(value: string, doc?: Document): ResinSurfaceOptions["core"] {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const hex = trimmed.match(/^#([\da-f]{6}|[\da-f]{3})$/i)?.[1];
  if (hex) {
    const expanded = hex.length === 3 ? [...hex].map((c) => c.repeat(2)).join("") : hex;
    const rgb = Number.parseInt(expanded, 16);
    return [(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255];
  }
  const rgb = trimmed.match(/^rgba?\(\s*(\d+(?:\.\d+)?)[, ]+([\d.]+)[, ]+([\d.]+)/);
  if (rgb) return [Number(rgb[1]) / 255, Number(rgb[2]) / 255, Number(rgb[3]) / 255];

  // Probe modern CSS color functions (color-mix, oklch, hsl) via a 1x1 canvas.
  if (!doc) return undefined;
  const canvas = doc.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const probe = canvas.getContext("2d", { willReadFrequently: true });
  if (!probe) return undefined;
  probe.fillStyle = "#010203";
  const sentinelA = probe.fillStyle;
  probe.fillStyle = trimmed;
  if (probe.fillStyle === sentinelA) {
    probe.fillStyle = "#040506";
    const sentinelB = probe.fillStyle;
    probe.fillStyle = trimmed;
    if (probe.fillStyle === sentinelB) return undefined;
  }
  probe.clearRect(0, 0, 1, 1);
  probe.fillRect(0, 0, 1, 1);
  const pixel = probe.getImageData(0, 0, 1, 1).data;
  return [(pixel[0] ?? 0) / 255, (pixel[1] ?? 0) / 255, (pixel[2] ?? 0) / 255];
}

export function createSurface(
  element: HTMLElement,
  initial: ResinSurfaceOptions,
  label: (transform: string | undefined) => void,
) {
  let options = initial;
  let depth: (typeof depths)[keyof typeof depths] = depths.standard;
  let rect: DOMRectReadOnly = element.getBoundingClientRect();
  let radius = 0;
  let armed = false;
  let tokenCore: ResinSurfaceOptions["core"];
  let mode: ResinMode = "css";
  let hovered = false;
  let focused = false;
  let pressed = false;
  let pointer = center;
  let lastLabel: string | undefined;
  const physical = () => options.material === "raised" || options.material === "dock";
  const lift = createSpring(0, LIFT_ENGAGE);
  const press = createSpring(0, PRESS_SPRING);
  const hover = createSpring(0, LIFT_ENGAGE);
  const prox = createSpring(0, PROXIMITY_SPRING);
  const dark = createSpring(0, THEME_MELT);
  const trackX = createSpring(0.5, TRACK_ACTIVE);
  const trackY = createSpring(0.5, TRACK_ACTIVE);
  const contactX = createSpring(0.5, CONTACT_SPRING);
  const contactY = createSpring(0.5, CONTACT_SPRING);
  const springs = [lift, press, hover, prox, dark, trackX, trackY, contactX, contactY];
  const waves: Wave[] = [];
  const waveUniforms = new Float32Array(16);
  let initialized = false;

  function updateTargets() {
    const engaged = hovered || focused || armed;
    const liftTuning = pressed ? LIFT_PRESS : engaged ? LIFT_ENGAGE : LIFT_EXHALE;
    setSpringTuning(lift, liftTuning);
    setSpringTuning(hover, liftTuning);
    setSpringTuning(trackX, engaged ? TRACK_ACTIVE : TRACK_RELAX);
    setSpringTuning(trackY, engaged ? TRACK_ACTIVE : TRACK_RELAX);
    const [rest, up, down] = physical()
      ? depth.lifts
      : options.material === "flush"
        ? depth.flushLifts
        : [0, 0, 0];
    lift.target = pressed ? down : engaged ? up : rest;
    hover.target = engaged ? 1 : 0;
    press.target = pressed ? 1 : 0;
    [trackX.target, trackY.target] = hovered ? pointer : center;
    if (pressed) [contactX.target, contactY.target] = pointer;
  }

  function updateLabel(transform: string | undefined) {
    if (transform === lastLabel) return;
    lastLabel = transform;
    label(transform);
  }

  return {
    element,
    get rect() {
      return rect;
    },
    get mode() {
      return mode;
    },
    syncRect() {
      rect = element.getBoundingClientRect();
    },
    configure(next: ResinSurfaceOptions) {
      options = next;
      if (options.disabled) {
        hovered = false;
        focused = false;
        pressed = false;
        prox.target = 0;
        waves.length = 0;
      }
      updateTargets();
    },
    measure(style: CSSStyleDeclaration) {
      rect = element.getBoundingClientRect();
      const value = element.closest("[data-kb-depth]")?.getAttribute("data-kb-depth");
      depth = value === "subtle" || value === "expressive" ? depths[value] : depths.standard;
      armed = element.hasAttribute("data-popup-open");
      const coreValue = style.getPropertyValue("--_kb-resin-core").trim();
      tokenCore = readCore(coreValue, element.ownerDocument);
      radius = options.radius ?? (Number.parseFloat(style.borderTopLeftRadius) || 0);
      const themeScope = element.closest("[data-theme], [data-kb-theme]");
      const activeTheme =
        themeScope?.getAttribute("data-theme") ??
        themeScope?.getAttribute("data-kb-theme") ??
        style.colorScheme;
      dark.target = activeTheme === "dark" ? 1 : 0;
      updateTargets();
      if (!initialized) {
        advanceSprings(springs, 0, true);
        initialized = true;
      }
      return (
        value !== "off" &&
        (!coreValue || options.core !== undefined || tokenCore !== undefined) &&
        style.getPropertyValue("--kb-surface-depth-motion").trim() !== "0"
      );
    },
    setMode(next: ResinMode) {
      mode = next;
      if (next === "css") {
        waves.length = 0;
        pressed = false;
        hovered = false;
        prox.target = 0;
        pointer = center;
        updateTargets();
        advanceSprings(springs, 0, true);
        updateLabel(undefined);
      }
    },
    pointer(at: Point, over: boolean, down: boolean) {
      pointer = at;
      hovered = over;
      pressed = down;
      updateTargets();
    },
    focus(value: boolean) {
      focused = value;
      updateTargets();
    },
    proximity(value: number) {
      const next = options.disabled ? 0 : Math.min(1, Math.max(0, value));
      if (Math.abs(prox.target - next) < 1e-3) return false;
      prox.target = next;
      return true;
    },
    wave(point: Point, energy: number) {
      if (mode !== "webgl") return;
      if (waves.length === 4) waves.shift();
      waves.push({ point, age: 0, energy });
    },
    step(seconds: number, visible: boolean) {
      const moving = advanceSprings(springs, seconds, !visible);
      if (!visible) {
        waves.length = 0;
        updateLabel(undefined);
        return false;
      }
      for (const wave of waves) wave.age += seconds;
      while (waves[0] && waves[0].age >= depth.persist * 1.45) waves.shift();
      const y = (physical() ? 1.4 : 0) - lift.x;
      if (options.material !== "ghost") {
        const tiltWeight = hover.x * (1 - press.x);
        const rx = (0.5 - trackY.x) * tiltWeight * 7.5;
        const ry = (trackX.x - 0.5) * tiltWeight * 8.5;
        const base = `translate3d(0, ${y.toFixed(2)}px, 0) scale(${(1 - 0.008 * press.x).toFixed(4)})`;
        const tilt =
          Math.abs(rx) > 0.02 || Math.abs(ry) > 0.02
            ? ` perspective(480px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`
            : "";
        updateLabel(base + tilt);
      } else {
        updateLabel(undefined);
      }
      return moving || waves.length > 0;
    },
    paint(): ResinPaint {
      waveUniforms.fill(0);
      waves.forEach(({ point, age, energy }, index) => {
        waveUniforms.set([point[0], point[1], age, energy * depth.energy], index * 4);
      });
      const light = options.material === "raised" ? 0.91 : 0.83;
      const base = light + (0.21 - light) * dark.x;
      const core = options.core ?? tokenCore;
      return {
        material: options.material,
        rect,
        radius,
        lift: lift.x,
        hover: hover.x,
        prox: prox.x,
        press: press.x,
        dark: dark.x,
        persist: depth.persist,
        dispersion: depth.dispersion,
        core: core ? [...core] : [base, base, base],
        tracks: [trackX.x, trackY.x],
        contact: [contactX.x, contactY.x],
        dockOffset: options.dockOffset ?? [0, 0],
        waves: waveUniforms,
      };
    },
  };
}

export type Surface = ReturnType<typeof createSurface>;
