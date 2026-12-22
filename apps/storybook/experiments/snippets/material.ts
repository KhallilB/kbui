import { createSpring } from "@kb.ui/react/motion";
import { createProgressive, type ProgressiveOptions } from "../kit/progressive";
import library from "./library.frag?raw";

/** One of the original world materials, running on the shared renderer. */
export const createMaterial = (
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  fragment: string,
  options: ProgressiveOptions = {},
) => createProgressive(canvas, gl, fragment, { ...options, library });

/** `speed` in radians a second; `calm` 1 never overshoots, lower wobbles. */
export const spring = (value: number, speed: number, calm = 1) =>
  createSpring(value, [speed * speed, 2 * calm * speed]);
export type Spring = ReturnType<typeof spring>;

/** Centre and half size of an element, measured from the middle of a canvas, y up. */
export function placeIn(canvas: Element, element: Element, unit: number) {
  const from = canvas.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  return [
    (box.left + box.width / 2 - from.left - from.width / 2) / unit,
    -(box.top + box.height / 2 - from.top - from.height / 2) / unit,
    box.width / 2 / unit,
    box.height / 2 / unit,
  ] as const;
}

/** OKLCH to the linear light shaders work in, clipped to sRGB. */
export function oklch(lightness: number, chroma: number, hue: number) {
  const angle = (hue * Math.PI) / 180;
  const a = chroma * Math.cos(angle);
  const b = chroma * Math.sin(angle);
  const [l, m, s] = [
    lightness + 0.3963377774 * a + 0.2158037573 * b,
    lightness - 0.1055613458 * a - 0.0638541728 * b,
    lightness - 0.0894841775 * a - 1.291485548 * b,
  ].map((part) => part ** 3);
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((part) => Math.min(1, Math.max(0, part)));
}
