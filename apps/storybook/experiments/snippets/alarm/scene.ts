import { advanceSprings } from "@kb.ui/react/motion";
import { clamp, mix } from "../../kit/math";
import type { SceneView } from "../../kit/Scene";
import { createMaterial, placeIn, spring } from "../material";
import { angleOf, arcOf, drawDial, UNIT } from "./dial";
import panel from "./panel.frag?raw";
import type { Sensor } from "./sensors";
import sky from "./sky.frag?raw";

export interface Board {
  sensor: Sensor;
  /** Knob position: 0, 1 or 2. */
  choice: number;
  limit: number;
  wait: number;
  on: boolean;
  /** What the needle points at. */
  reading: number;
  pressed: boolean;
  ringing: boolean;
  parts: Partial<
    Record<
      "gauge" | "knob" | "encoder" | "lcd" | "toggle" | "lamp" | "button" | "paper",
      Element | null
    >
  >;
}

export const DETENT = [-50, 0, 50];
const degrees = Math.PI / 180;

export function createPlate(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  board: Board,
): SceneView {
  const view = createMaterial(canvas, gl, panel, { maxScale: 2, hold: 40, blend: 0.7 });
  const face = document.createElement("canvas");
  const knob = spring(DETENT[board.choice], 26, 0.62);
  const toggle = spring(board.on ? 1 : -1, 21, 0.58);
  const needle = spring(0, 8.5, 0.6);
  const encoder = spring(board.wait * 6, 26, 0.9);
  const button = spring(0, 34, 0.72);
  const lamp = spring(0.1, 12);
  const limit = spring(board.limit, 16);
  const settling = [knob, toggle, encoder, button, limit];
  let places: Record<string, readonly number[]> = {};
  let shape = "";
  let drawn = "";
  let clock = 0;
  let sensor = board.sensor;
  let wasOn = board.on;
  let sweepUp = 0;

  const measure = () => {
    const spots: Record<string, readonly number[]> = {};
    for (const [name, element] of Object.entries(board.parts))
      if (element) spots[name] = placeIn(canvas, element, UNIT);
    const next = JSON.stringify(spots);
    if (next === shape) return false;
    shape = next;
    places = spots;
    view.wake();
    return true;
  };
  document.fonts.ready.then(() => {
    drawn = "";
  });

  return {
    resize: view.resize,
    frame(seconds, still) {
      view.still = still;
      const moved = measure();
      const { gauge, lamp: light } = places;
      if (!gauge || !light) return;
      if (sensor !== board.sensor) {
        sensor = board.sensor;
        limit.x = limit.target = board.limit;
        limit.v = 0;
      }
      if (board.on && !wasOn && !still) sweepUp = 0.55;
      wasOn = board.on;
      sweepUp = Math.max(0, sweepUp - seconds);
      clock += still ? 0 : seconds;
      knob.target = DETENT[board.choice];
      toggle.target = board.on ? 1 : -1;
      encoder.target = board.wait * 6;
      button.target = board.pressed ? 0.17 : 0;
      limit.target = board.limit;
      const { sweep } = arcOf(gauge[2] * 2, gauge[3] * 2);
      const span = sensor.max - sensor.min;
      // A working meter is never quite still.
      const tremble = still ? 0 : Math.sin(clock * 2.3) * 0.0022 + Math.sin(clock * 5.1) * 0.0012;
      needle.target = sweepUp > 0 ? 1.01 : (board.reading - sensor.min) / span + tremble;
      lamp.target = board.ringing
        ? Math.sin(clock * 14) > 0 || still
          ? 1
          : 0.1
        : board.on
          ? 0.85
          : 0.06;
      const shown = `${sensor.place}${limit.x.toFixed(2)}${shape}`;
      if (shown !== drawn) {
        drawn = shown;
        drawDial(face, gauge[2] * 2, gauge[3] * 2, sensor, limit.x);
        view.picture("uDial", face);
      }
      const moving = advanceSprings(settling, seconds, still) || moved;
      const live = advanceSprings([needle, lamp], seconds, still);
      const angle = (clamp(needle.x, -0.02, 1.02) * 2 - 1) * sweep;
      const half = [canvas.clientWidth / 2, canvas.clientHeight / 2];
      const patch = (x: number, y: number, w: number, h: number) =>
        [half[0] + (x - w) * UNIT, half[1] + (y - h) * UNIT, 2 * w * UNIT, 2 * h * UNIT] as const;
      view.draw(
        moving,
        seconds,
        {
          uV: [0, 0, UNIT * view.scale],
          uMv: moving ? 1 : 0,
          uW: [half[0] / UNIT, half[1] / UNIT],
          uK: places.knob.slice(0, 2),
          uE: places.encoder.slice(0, 2),
          uTc: places.toggle.slice(0, 2),
          uL: light.slice(0, 2),
          uB: places.button,
          uG: gauge,
          uD: places.lcd,
          uP: places.paper,
          uKa: knob.x * degrees,
          uEa: encoder.x * degrees,
          uTg: toggle.x,
          uBt: button.x,
          uNd: angle,
          uAm: sweep,
          uStop: angleOf(sensor, limit.x, sweep),
          uLg: lamp.x,
          uLc: board.ringing ? [1, 0.12, 0.02] : [0.1, 0.9, 0.26],
        },
        live
          ? [patch(gauge[0], gauge[1], gauge[2], gauge[3]), patch(light[0], light[1], 0.3, 0.3)]
          : undefined,
      );
    },
  };
}

export function createSky(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  board: Board,
): SceneView {
  const view = createMaterial(canvas, gl, sky, {
    maxScale: 0.5,
    grain: 0.006,
    hold: 8,
    blend: 0.25,
  });
  const rain = spring(0, 1.6);
  let clock = 0;
  let due = 0;
  return {
    resize: view.resize,
    frame(seconds, still) {
      view.still = still;
      rain.target = board.choice === 2 ? 1 : 0;
      const changing = advanceSprings([rain], seconds, still);
      clock += still ? 0 : seconds * 0.4;
      due += seconds;
      if (due < 0.045 && !changing) return;
      due = 0;
      view.draw(!still || changing, 0, { uT: clock, uRain: mix(0, 1, rain.x) });
    },
  };
}
