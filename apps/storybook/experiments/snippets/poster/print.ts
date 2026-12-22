import { clamp, mix } from "../../kit/math";
import { ART, SCENES, type SceneName } from "./scenes";

export const SHEET = { width: 600, height: 860 };
/** Presses like this cannot print to the edge, so paper shows all round. */
export const MARGIN = 26;
export const PAGE = { width: SHEET.width + 2 * MARGIN, height: SHEET.height + 2 * MARGIN };
const PAPER = "#f7f7f2";
const KEY = "#141313";
/** Bright ink first. The dark one carries the drawing. */
export const INKS = {
  Pink: { name: "Pink and blue", bright: "#ff48b0", dark: "#0078bf" },
  Orange: { name: "Orange and teal", bright: "#ff7a3d", dark: "#00737d" },
  Yellow: { name: "Yellow and violet", bright: "#ffd60a", dark: "#5a49a8" },
} as const;
export type InkName = keyof typeof INKS;

export interface Poster {
  title: string;
  when: string;
  where: string;
  scene: SceneName;
  night: boolean;
  inks: InkName;
  /** Zero is a proof; every print after that misses in its own way. */
  copy: number;
}

/** The part of the sheet to draw, in sheet units, and its size in pixels. */
export interface Crop {
  x: number;
  y: number;
  scale: number;
  width: number;
  height: number;
}

const sheetOf = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
};
type Pen = CanvasRenderingContext2D;
const penOf = (canvas: HTMLCanvasElement) =>
  canvas.getContext("2d", { willReadFrequently: true }) as Pen;

/** Ink never lies flat: pinholes, and a slow mottle where the drum ran dry. */
let grain: HTMLCanvasElement | undefined;
function grainOf() {
  if (grain) return grain;
  const size = 512;
  grain = sheetOf(size, size);
  const pen = penOf(grain);
  const image = pen.createImageData(size, size);
  let seed = 99;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const low = Array.from({ length: 1024 }, random);
  const at = (u: number, v: number) => {
    const [a, b] = [Math.floor(u), Math.floor(v)];
    const cell = (i: number, j: number) => low[(j & 31) * 32 + (i & 31)];
    return mix(
      mix(cell(a, b), cell(a + 1, b), u - a),
      mix(cell(a, b + 1), cell(a + 1, b + 1), u - a),
      v - b,
    );
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const mottle = at(x / 16, y / 16) * 0.6 + at(x / 64, y / 64) * 0.4;
      const speck = random();
      const lost =
        (speck > 0.985 - 0.05 * mottle ? 0.55 : 0) + speck * 0.1 * mottle + 0.03 * random();
      image.data[(y * size + x) * 4 + 3] = 255 * clamp(lost);
    }
  pen.putImageData(image, 0, 0);
  return grain;
}

const plates = new Map<string, readonly [HTMLCanvasElement, HTMLCanvasElement]>();
/** Two grey plates for a scene, drawn once at twice the art size. */
function platesOf(scene: SceneName, night: boolean) {
  const key = `${scene}${night}`;
  const known = plates.get(key);
  if (known) return known;
  const made = [0, 1].map(() => sheetOf(ART.width * 2, ART.height * 2));
  const pens = made.map((canvas) => {
    const pen = canvas.getContext("2d") as Pen;
    pen.scale(2, 2);
    return pen;
  });
  SCENES[scene](pens[0], pens[1], night);
  const pair = [made[0], made[1]] as const;
  plates.set(key, pair);
  return pair;
}

const PITCH = 5.1;
/** Two classic screen angles, 45 and 18 degrees, so the dots make rosettes instead of moire. */
const ANGLES = [Math.PI / 4, Math.atan(1 / 3)];

/** Turns a grey plate into round dots at whatever size is asked for, so they stay round. */
function screen(plate: HTMLCanvasElement, angle: number, crop: Crop) {
  const width = Math.round(crop.width);
  const height = Math.round(crop.height);
  const canvas = sheetOf(width, height);
  const pen = penOf(canvas);
  const unit = 1 / crop.scale;
  pen.drawImage(
    plate,
    crop.x * 2,
    crop.y * 2,
    width * unit * 2,
    height * unit * 2,
    0,
    0,
    width,
    height,
  );
  const image = pen.getImageData(0, 0, width, height);
  const turn = (2 * Math.PI) / PITCH;
  const edge = 1.1 / (unit * turn);
  const wave = (count: number, start: number, by: number) => {
    const cos = new Float32Array(count);
    const sin = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const phase = (start + i * unit) * by * turn;
      cos[i] = Math.cos(phase);
      sin[i] = Math.sin(phase);
    }
    return [cos, sin] as const;
  };
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const [xcCos, xcSin] = wave(width, crop.x, c);
  const [xsCos, xsSin] = wave(width, crop.x, s);
  const [ycCos, ycSin] = wave(height, crop.y, c);
  const [ysCos, ysSin] = wave(height, crop.y, s);
  for (let y = 0, i = 3; y < height; y++)
    for (let x = 0; x < width; x++, i += 4) {
      const tone = image.data[i];
      if (!tone || tone >= 250) continue;
      const dot =
        0.5 -
        0.25 *
          (xcCos[x] * ysCos[y] - xcSin[x] * ysSin[y] + xsCos[x] * ycCos[y] + xsSin[x] * ycSin[y]);
      image.data[i] = 255 * clamp((tone / 255 - dot) * edge + 0.5);
    }
  pen.putImageData(image, 0, 0);
  return canvas;
}

let kept: { key: string; dots: readonly [HTMLCanvasElement, HTMLCanvasElement] } | undefined;
function dotsOf({ scene, night }: Poster, crop: Crop, keep: boolean) {
  const key = [scene, night, crop.scale, crop.width].join();
  if (keep && kept?.key === key) return kept.dots;
  const [bright, dark] = platesOf(scene, night);
  const dots = [screen(bright, ANGLES[0], crop), screen(dark, ANGLES[1], crop)] as const;
  if (keep) kept = { key, dots };
  return dots;
}

const face = (pen: Pen, weight: number, size: number, stretch: CanvasFontStretch) => {
  pen.font = `${weight} ${size}px Archivo, "Arial Narrow", Arial, sans-serif`;
  pen.fontStretch = stretch;
};

/** Breaks a title over one or two lines at the size that fills the sheet best. */
function fitTitle(pen: Pen, title: string) {
  const words = title.trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (!words.length) return { size: 0, lines: [] as string[] };
  const room = SHEET.width - 44;
  const sizeFor = (lines: string[], cap: number) => {
    face(pen, 900, 100, "extra-condensed");
    pen.letterSpacing = "-3px";
    pen.wordSpacing = "9px";
    const widest = Math.max(...lines.map((line) => pen.measureText(line).width));
    return Math.min(cap, (room / widest) * 100);
  };
  let best = { size: sizeFor([words.join(" ")], 250), lines: [words.join(" ")] };
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const size = sizeFor(lines, 168);
    if (size * 1.5 > best.size * (best.lines.length === 1 ? 1 : 1.5)) best = { size, lines };
  }
  return best;
}

const MISSES = [
  [4, 3, -3, -2],
  [-3, 4, 3, -3],
  [5, -2, -2, 3],
  [2, 5, -4, 1],
  [-4, -3, 3, 3],
];

/** Runs the sheet through the press: bright ink, dark ink, then black, each on its own plate. */
export function printPoster(canvas: HTMLCanvasElement, poster: Poster, crop: Crop, keep = false) {
  const pen = canvas.getContext("2d") as Pen;
  const { width, height, scale } = crop;
  if (canvas.width !== Math.round(width)) canvas.width = Math.round(width);
  if (canvas.height !== Math.round(height)) canvas.height = Math.round(height);
  const printed = poster.copy > 0;
  const { bright, dark } = INKS[poster.inks];
  const [px, py, bx, by] = printed ? MISSES[(poster.copy - 1) % MISSES.length] : [0, 0, 0, 0];
  const [brightDots, darkDots] = dotsOf(poster, crop, keep);

  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.globalCompositeOperation = "source-over";
  pen.fillStyle = PAPER;
  pen.fillRect(0, 0, width, height);
  const plate = sheetOf(width, height);
  const ink = plate.getContext("2d") as Pen;
  const pull = (color: string, dx: number, dy: number, draw: () => void) => {
    const at = [(dx - crop.x) * scale, (dy - crop.y) * scale] as const;
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.globalCompositeOperation = "source-over";
    ink.clearRect(0, 0, width, height);
    ink.setTransform(scale, 0, 0, scale, ...at);
    ink.fillStyle = ink.strokeStyle = "#000";
    draw();
    const holes = ink.createPattern(grainOf(), "repeat");
    ink.setTransform(scale / 2, 0, 0, scale / 2, ...at);
    ink.globalCompositeOperation = "destination-out";
    if (holes) ink.fillStyle = holes;
    ink.fillRect(
      crop.x * 2 - 40,
      crop.y * 2 - 40,
      (width / scale) * 2 + 80,
      (height / scale) * 2 + 80,
    );
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.globalCompositeOperation = "source-in";
    ink.fillStyle = color;
    ink.fillRect(0, 0, width, height);
    pen.globalCompositeOperation = "multiply";
    pen.drawImage(plate, 0, 0);
  };
  const picture = (dots: HTMLCanvasElement) => {
    ink.save();
    ink.beginPath();
    ink.rect(0, 0, ART.width, ART.height);
    ink.clip();
    ink.drawImage(dots, crop.x, crop.y, width / scale, height / scale);
    ink.restore();
  };

  const { size, lines } = fitTitle(ink, poster.title);
  const lead = size * 0.8;
  const base = 772;
  const title = (dx = 0, dy = 0, outline = false) => {
    face(ink, 900, size, "extra-condensed");
    ink.letterSpacing = `${-0.03 * size}px`;
    ink.wordSpacing = `${0.09 * size}px`;
    ink.textAlign = "left";
    ink.textBaseline = "alphabetic";
    lines.forEach((line, i) => {
      const y = base - (lines.length - 1 - i) * lead + dy;
      if (outline) ink.strokeText(line, 20 + dx, y);
      else ink.fillText(line, 20 + dx, y);
    });
    ink.letterSpacing = "0px";
    ink.wordSpacing = "0px";
  };
  // The sheet under the picture is one solid of bright ink, so the title always sits on colour.
  pull(printed ? bright : "#9ccbe6", px, py, () => {
    picture(brightDots);
    ink.fillRect(0, ART.height, SHEET.width, SHEET.height - ART.height);
    ink.globalCompositeOperation = "destination-out";
    if (printed) title(size * 0.03, size * 0.026);
    ink.globalCompositeOperation = "source-over";
  });
  pull(printed ? dark : "#8fc3e0", bx, by, () => {
    picture(darkDots);
    if (!printed) return;
    ink.globalCompositeOperation = "destination-out";
    title(size * 0.03, size * 0.026);
    ink.globalCompositeOperation = "source-over";
  });
  pull(KEY, 0, 0, () => {
    ink.lineWidth = 3;
    title(0, 0, !printed);
    face(ink, 800, 27, "condensed");
    const room = SHEET.width - 44;
    const line = (text: string, y: number) => {
      face(ink, 800, 27, "condensed");
      const wide = ink.measureText(text).width;
      if (wide > room) face(ink, 800, (27 * room) / wide, "condensed");
      ink.fillText(text, 22, y);
    };
    line(poster.when, 812);
    line(poster.where, 842);
  });
}
