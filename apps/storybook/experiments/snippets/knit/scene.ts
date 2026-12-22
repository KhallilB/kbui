import { advanceSprings } from "@kb.ui/react/motion";
import { clamp, linear, mix } from "../../kit/math";
import type { SceneView } from "../../kit/Scene";
import { createMaterial, placeIn, spring } from "../material";
import { type Chart, ROUNDS } from "./pattern";
import wool from "./wool.frag?raw";

/** Yarn colour, how much loose fibre it has, and how much it shines. */
export const YARN = {
  cream: { color: "#efe4cb", fuzz: 0.55, shine: 0.15 },
  fawn: { color: "#b48a63", fuzz: 1, shine: 0.1 },
  ice: { color: "#cfe0e2", fuzz: 0.1, shine: 1 },
} as const;
export type Yarn = keyof typeof YARN;
export const YARNS = Object.keys(YARN) as Yarn[];

/** CSS pixels in one scene unit. */
const UNIT = 100;
/** A stitch is a little wider than it is tall. */
export const TALL = 0.8;
/** How far into the next round the needles wait, so the join is always in view. */
const WAITING = 0.2;

export interface Work {
  chart: Chart;
  yarn: Yarn;
  round: number;
  /** Stitches across the band; the hat goes on round the back. */
  across: number;
  pressed: boolean;
}
export interface Places {
  band: HTMLElement | null;
  patch: HTMLElement | null;
  button: HTMLElement | null;
  balls: readonly (HTMLElement | null)[];
}

function drawChart(chart: Chart) {
  const canvas = document.createElement("canvas");
  canvas.width = chart[0].length;
  canvas.height = chart.length;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const image = context.createImageData(canvas.width, canvas.height);
  for (const [round, row] of chart.entries())
    for (const [x, yarn] of row.entries()) {
      const at = ((chart.length - 1 - round) * canvas.width + x) * 4;
      image.data[at] = yarn;
      image.data[at + 3] = 255;
    }
  context.putImageData(image, 0, 0);
  return canvas;
}

export function createKnitting(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  work: Work,
  places: Places,
  onRound: (round: number) => void,
): SceneView {
  const view = createMaterial(canvas, gl, wool, { maxScale: 1.6, grain: 0.008, hold: 40 });
  const yarn = YARN[work.yarn];
  const color = linear(yarn.color).map((channel) => spring(channel, 6));
  const fuzz = spring(yarn.fuzz, 6);
  const shine = spring(yarn.shine, 6);
  const chosen = YARNS.map((name) => spring(name === work.yarn ? 1 : 0, 7));
  const press = spring(0, 26, 0.5);
  const pullX = spring(0, 15, 0.34);
  const pullY = spring(0, 15, 0.34);
  const away = spring(1, 5);
  const springs = [...color, fuzz, shine, ...chosen, press, pullX, pullY, away];
  let chart: Chart | null = null;
  let done = work.round + WAITING;
  let hold: { x: number; y: number; round: number | null } | null = null;
  const grip = [0, 0];

  const down = (event: PointerEvent) => {
    const band = places.band;
    if (!band?.contains(event.target as Node)) return;
    band.setPointerCapture(event.pointerId);
    const box = band.getBoundingClientRect();
    const level = 1 - (event.clientY - box.top) / box.height;
    // Near the needles you move them; lower down you pull the cloth.
    const onNeedles = Math.abs(level * ROUNDS - work.round - 1) < 4;
    hold = { x: event.clientX, y: event.clientY, round: onNeedles ? work.round : null };
    grip[0] = (event.clientX - box.left - box.width / 2) / UNIT;
    grip[1] = -(event.clientY - box.top - box.height / 2) / UNIT;
    view.wake();
  };
  const move = (event: PointerEvent) => {
    const band = places.band;
    if (!band) return;
    const box = band.getBoundingClientRect();
    if (!hold) {
      const level = 1 - (event.clientY - box.top) / box.height;
      band.dataset.over = Math.abs(level * ROUNDS - work.round - 1) < 4 ? "needles" : "cloth";
      return;
    }
    if (hold.round !== null) {
      const rounds = Math.round(((hold.y - event.clientY) / box.height) * ROUNDS);
      onRound(clamp(hold.round + rounds, 0, ROUNDS));
      return;
    }
    const x = (event.clientX - hold.x) / UNIT;
    const y = -(event.clientY - hold.y) / UNIT;
    const length = Math.hypot(x, y);
    const give = length ? (0.62 * (1 - Math.exp(-length / 0.62))) / length : 0;
    pullX.x = pullX.target = x * give;
    pullY.x = pullY.target = y * give;
    pullX.v = pullY.v = 0;
    view.wake();
  };
  const up = () => {
    hold = null;
    pullX.target = pullY.target = 0;
  };
  const section = canvas.closest("section");
  section?.addEventListener("pointerdown", down);
  section?.addEventListener("pointermove", move);
  addEventListener("pointerup", up);
  addEventListener("pointercancel", up);

  return {
    resize: view.resize,
    dispose() {
      section?.removeEventListener("pointerdown", down);
      section?.removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    },
    frame(seconds, still) {
      view.still = still;
      const { band, patch, button, balls } = places;
      if (!band || !patch || !button) return;
      if (chart !== work.chart) {
        chart = work.chart;
        view.picture("uPat", drawChart(chart), false);
      }
      const now = YARN[work.yarn];
      linear(now.color).forEach((channel, i) => {
        color[i].target = channel;
      });
      fuzz.target = now.fuzz;
      shine.target = now.shine;
      YARNS.forEach((name, i) => {
        chosen[i].target = name === work.yarn ? 1 : 0;
      });
      press.target = work.pressed ? 1 : 0;
      const finished = work.round >= ROUNDS;
      const goal = finished ? ROUNDS : work.round + WAITING;
      const gap = goal - done;
      if (still || Math.abs(gap) < 0.004) done = goal;
      else {
        // One round takes a moment; a jump of many hurries.
        const pace = Math.max(1.5, Math.abs(gap) * 3.4);
        done += Math.sign(gap) * Math.min(Math.abs(gap), pace * seconds);
      }
      away.target = finished && done === goal ? 0 : 1;
      const knitting = done !== goal;
      const moving = advanceSprings(springs, seconds, still) || knitting || Boolean(hold);
      const [x, y, halfWidth, halfHeight] = placeIn(canvas, band, UNIT);
      const stitch = (halfWidth * 2) / work.across;
      view.blend = mix(0.65, 0.85, knitting ? 1 : 0);
      view.draw(moving, seconds, {
        uV: [0, 0, UNIT * view.scale],
        // Two spare stitches each side run past the edge of the page.
        uSw: [x, y, halfWidth + 2 * stitch, halfHeight],
        uN: work.across + 4,
        uRows: ROUNDS,
        uPg: done,
        uMv: knitting ? 1 : 0,
        uWork: clamp(away.x),
        uPan: placeIn(canvas, patch, UNIT),
        uBt: placeIn(canvas, button, UNIT),
        uBp: clamp(press.x, -0.4, 1.2),
        uG: grip,
        uD: [pullX.x, pullY.x],
        uFz: fuzz.x,
        uSh: shine.x,
        uYa: color.map((channel) => channel.x),
        uSel: chosen.map((ball) => clamp(ball.x)),
        uY: balls.flatMap((ball) => (ball ? placeIn(canvas, ball, UNIT).slice(0, 3) : [99, 99, 1])),
        uYc: YARNS.flatMap((name) => linear(YARN[name].color)),
      });
    },
  };
}
