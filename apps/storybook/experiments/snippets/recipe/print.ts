import { type Card, IDEAS } from "./card";

/** Page size in texture pixels; the sheet is 0.74 by 1. */
const WIDE = 1096;
const TALL = 1480;
const EDGE = 116;
const SIZE = 38;
const LEAD = 71;

/** Centre and half size on the sheet, y up, the way the shader wants it. */
export type Mark = readonly [number, number, number, number];
const fonts = (size: number) => `400 ${size}px Literata, Georgia, serif`;

/** Sets a card. Red is ink; blue is the other cook's wording, under each idea. */
export function printCard(canvas: HTMLCanvasElement, card: Card) {
  canvas.width = WIDE;
  canvas.height = TALL;
  const pen = canvas.getContext("2d");
  const marks: Mark[] = IDEAS.map(() => [9, 9, 0.01, 0.01]);
  if (!pen) return marks;
  pen.fillStyle = "#000";
  pen.fillRect(0, 0, WIDE, TALL);
  pen.globalCompositeOperation = "lighter";
  pen.fillStyle = "#f00";
  pen.font = '400 138px "Instrument Serif", Georgia, serif';
  pen.fillText("Apple cake", EDGE - 6, 218);
  pen.font = fonts(32);
  pen.fillText(card.subtitle, EDGE, 280);
  pen.font = fonts(SIZE);
  const space = pen.measureText(" ").width;
  const first = card.lines.length - card.steps;
  let y = 388;
  card.lines.forEach((line, at) => {
    const step = at - first;
    if (step === 0) {
      pen.fillRect(EDGE, y - 34, WIDE - EDGE * 2, 3);
      y += 46;
    }
    if (step >= 0) pen.fillText(`${step + 1}.`, EDGE, y);
    const left = step >= 0 ? EDGE + 58 : EDGE;
    const right = WIDE - EDGE + 12;
    let x = left;
    const word = (text: string) => {
      const width = pen.measureText(text).width;
      if (x > left && x + width > right) {
        x = left;
        y += LEAD - 6;
      }
      pen.fillText(text, x, y);
      x += width;
      return width;
    };
    for (const piece of line) {
      if (typeof piece === "string") {
        for (const part of piece.split(/( )/)) {
          if (part === " ") x += space;
          else if (part) word(part);
        }
        continue;
      }
      const width = word(piece.now);
      const from = x - width;
      marks[IDEAS.findIndex(({ id }) => id === piece.idea)] = [
        ((from + width / 2) / WIDE) * 1.48 - 0.74,
        1 - ((y - 12) / TALL) * 2,
        ((width + 16) / WIDE) * 0.74,
        0.034,
      ];
      pen.fillStyle = "#00f";
      pen.font = "italic 600 33px Literata, Georgia, serif";
      pen.fillText(piece.other, from, y + 34);
      pen.font = fonts(SIZE);
      pen.fillStyle = "#f00";
    }
    y += step >= 0 ? LEAD + 26 : LEAD + 14;
  });
  pen.globalCompositeOperation = "source-over";
  return marks;
}

/** What the sun shines through: window panes in red, two branches in green and blue. */
export function drawWindow() {
  const size = 1024;
  const out = document.createElement("canvas");
  out.width = out.height = size;
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const layer = (color: string) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const pen = canvas.getContext("2d") as CanvasRenderingContext2D;
    pen.fillStyle = pen.strokeStyle = color;
    pen.lineCap = "round";
    return pen;
  };
  const leaf = (
    pen: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    long: number,
    wide: number,
  ) => {
    pen.save();
    pen.translate(x, y);
    pen.rotate(angle);
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.bezierCurveTo(long * 0.25, -wide, long * 0.75, -wide * 0.8, long, 0);
    pen.bezierCurveTo(long * 0.75, wide * 0.7, long * 0.25, wide, 0, 0);
    pen.fill();
    pen.restore();
  };
  const branch = (
    pen: CanvasRenderingContext2D,
    fromX: number,
    fromY: number,
    start: number,
    length: number,
    weight: number,
    depth: number,
  ) => {
    let [x, y, angle] = [fromX, fromY, start];
    for (let i = 0; i < 26; i++) {
      angle += (random() - 0.5) * 0.16;
      pen.lineWidth = weight * (1 - (i / 26) * 0.8);
      pen.beginPath();
      pen.moveTo(x, y);
      x += (Math.cos(angle) * length) / 26;
      y += (Math.sin(angle) * length) / 26;
      pen.lineTo(x, y);
      pen.stroke();
      if (i > 3 && depth > 0 && random() < 0.3) {
        const side = (random() < 0.5 ? -1 : 1) * (0.45 + random() * 0.5);
        const share = 0.3 + 0.25 * random();
        branch(pen, x, y, angle + side, length * share, weight * 0.45, depth - 1);
      }
      if (i > 2 && random() < (depth ? 0.5 : 0.95)) {
        const side = (i % 2 ? -1 : 1) * (0.55 + random() * 0.55);
        leaf(pen, x, y, angle + side, 34 + random() * 34, 8 + random() * 7);
      }
    }
    leaf(pen, x, y, angle, 46, 11);
  };
  const panes = layer("#f00");
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 4; j++) panes.fillRect(150 + i * 246, 40 + j * 240, 226, 222);
  const near = layer("#0f0");
  branch(near, 1010, 180, 2.75, 760, 11, 2);
  branch(near, 1015, 560, 2.95, 520, 8, 2);
  const far = layer("#00f");
  branch(far, 20, 900, -0.55, 760, 12, 2);
  branch(far, 560, 1020, -1.45, 560, 9, 2);
  const pen = out.getContext("2d");
  if (pen) {
    pen.fillStyle = "#000";
    pen.fillRect(0, 0, size, size);
    pen.globalCompositeOperation = "lighter";
    for (const { canvas } of [panes, near, far]) pen.drawImage(canvas, 0, 0);
  }
  return out;
}
