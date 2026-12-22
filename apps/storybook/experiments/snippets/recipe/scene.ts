import { advanceSprings } from "@kb.ui/react/motion";
import { clamp, mix, smooth } from "../../kit/math";
import type { SceneView } from "../../kit/Scene";
import { createMaterial, spring } from "../material";
import { type Card, cardFor, type Serves } from "./card";
import paper from "./paper.frag?raw";
import { drawWindow, printCard } from "./print";

/** How far the page is lifted: a curled corner, or all the way off. */
const REST = 0.42;
const OFF = 2.75;
const SUN = [-1.05, 0.62, 1.05];
const length = Math.hypot(...SUN);

const YOURS = { sugar: "yours", butter: "yours", spice: "yours", oven: "yours" } as const;

export interface Desk {
  card: Card;
  serves: Serves;
  /** Held up to a lamp, so the other wording shows through. */
  light: boolean;
  lifted: boolean;
  /** Strength of the light behind each idea, 0 to 1. */
  marks: readonly number[];
  onLift: (lifted: boolean) => void;
}

export function createDesk(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  desk: Desk,
  stage: () => HTMLElement | null,
): SceneView {
  const view = createMaterial(canvas, gl, paper, { maxScale: 1.75, grain: 0.009, hold: 40 });
  const [now, was] = [document.createElement("canvas"), document.createElement("canvas")];
  let places = { now: [] as number[], was: [] as number[] };
  let printed = desk.card;
  const print = () => {
    places = {
      now: printCard(now, desk.card).flat(),
      was: printCard(was, cardFor(YOURS, desk.serves)).flat(),
    };
    printed = desk.card;
    view.picture("uPg", now);
    view.picture("uPn", was);
  };
  print();
  view.picture("uGb", drawWindow());
  Promise.allSettled(
    ["400 40px Literata", "italic 500 40px Literata", '400 40px "Instrument Serif"'].map((font) =>
      document.fonts.load(font),
    ),
  ).then(print);

  const peel = spring(desk.lifted ? OFF : REST, 3.6);
  const lamp = spring(desk.light ? 1 : 0, 3);
  const marks = desk.marks.map((mark) => spring(mark, 5));
  let clock = 0;
  let size = 360;
  let wasLifted = desk.lifted;
  let grip: { x: number; from: number; last: number; time: number; speed: number } | null = null;

  const holder = stage();
  const down = (event: PointerEvent) => {
    holder?.setPointerCapture(event.pointerId);
    grip = {
      x: event.clientX,
      from: Math.min(peel.x, 2.2),
      last: event.clientX,
      time: event.timeStamp,
      speed: 0,
    };
  };
  const move = (event: PointerEvent) => {
    if (!grip) return;
    const seconds = Math.max(4, event.timeStamp - grip.time) / 1000;
    grip.speed = mix(grip.speed, (grip.last - event.clientX) / size / seconds, 0.4);
    grip.last = event.clientX;
    grip.time = event.timeStamp;
    peel.target = clamp(grip.from + ((grip.x - event.clientX) / size) * 1.05, 0, 2.2);
    peel.x = mix(peel.x, peel.target, 0.65);
  };
  const up = () => {
    if (!grip) return;
    const { speed, from } = grip;
    const lifted =
      from > 1.5 ? peel.x > 1.6 && speed > -0.6 : peel.x > 1.05 || (speed > 1.1 && peel.x > 0.6);
    grip = null;
    peel.target = lifted ? OFF : REST;
    if (lifted !== desk.lifted) desk.onLift(lifted);
  };
  holder?.addEventListener("pointerdown", down);
  holder?.addEventListener("pointermove", move);
  holder?.addEventListener("pointerup", up);
  holder?.addEventListener("pointercancel", up);

  return {
    resize: view.resize,
    dispose() {
      holder?.removeEventListener("pointerdown", down);
      holder?.removeEventListener("pointermove", move);
      holder?.removeEventListener("pointerup", up);
      holder?.removeEventListener("pointercancel", up);
    },
    frame(seconds, still) {
      view.still = still;
      const box = canvas.getBoundingClientRect();
      const place = holder?.getBoundingClientRect();
      if (!place || !box.width) return;
      if (printed !== desk.card) print();
      if (desk.lifted !== wasLifted) {
        wasLifted = desk.lifted;
        if (!grip) peel.target = desk.lifted ? OFF : REST;
      }
      lamp.target = desk.light ? 1 : 0;
      desk.marks.forEach((mark, i) => {
        marks[i].target = mark;
      });
      const changing = advanceSprings([peel, lamp, ...marks], seconds, still) || Boolean(grip);
      clock += still ? 0 : seconds;
      size = Math.min(place.width / 1.62, place.height / 2.12);
      view.blend = grip || Math.abs(peel.v) > 0.05 ? 0.55 : changing ? 0.3 : 0.14;
      const dim = 1 - 0.45 * lamp.x;
      const scale = view.scale;
      view.draw(changing || !still, seconds, {
        uV: [
          (place.left - box.left + place.width / 2) * scale,
          (box.bottom - place.bottom + place.height / 2) * scale,
          size * scale,
        ],
        uMv: 1,
        uPl: Math.max(0, peel.x),
        uFd: 1 - smooth(1.75, 2.45, peel.x),
        uNt: 0,
        uK: clamp(lamp.x),
        uT: clock,
        uLd: SUN.map((part) => part / length),
        uSc: [5.2 * dim, 3.55 * dim, 2.15 * dim],
        uAm: [0.5 * dim, 0.53 * dim, 0.62 * dim],
        uPan: [99, 99, 0.1, 0.1],
        uPr: 0.05,
        uNew: places.now,
        uOld: places.was,
        uCw: marks.map((mark) => mark.x),
      });
    },
  };
}
