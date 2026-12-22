import type { createField } from "../kit/gl";
import { GRID, type Ink } from "./cloud";

const CELL = { width: 112, height: 184, pad: 10 };
const DETAIL = 2;

/** Squared distance to the nearest zero, one row at a time (Felzenszwalb and Huttenlocher). */
function sweep(grid: Float64Array, offset: number, stride: number, length: number) {
  const parabolas = new Int32Array(length);
  const edges = new Float64Array(length + 1);
  const source = new Float64Array(length);
  for (let i = 0; i < length; i++) source[i] = grid[offset + i * stride];
  let k = 0;
  edges[0] = -1e20;
  edges[1] = 1e20;
  const cross = (q: number, v: number) =>
    (source[q] + q * q - (source[v] + v * v)) / (2 * q - 2 * v);
  for (let q = 1; q < length; q++) {
    let s = cross(q, parabolas[k]);
    while (s <= edges[k]) s = cross(q, parabolas[--k]);
    parabolas[++k] = q;
    edges[k] = s;
    edges[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < length; q++) {
    while (edges[k + 1] < q) k++;
    grid[offset + q * stride] = (q - parabolas[k]) ** 2 + source[parabolas[k]];
  }
}

function distance(inside: Uint8Array, width: number, height: number, of: 0 | 1) {
  const grid = new Float64Array(width * height);
  for (let i = 0; i < grid.length; i++) grid[i] = inside[i] === of ? 0 : 1e9;
  for (let x = 0; x < width; x++) sweep(grid, x, width, height);
  for (let y = 0; y < height; y++) sweep(grid, y * width, 1, width);
  return grid;
}

/** Ten digits as signed distances, in world units where a digit is `unitHeight` tall. */
export function uploadDigits(
  field: ReturnType<typeof createField>,
  font: string,
  unitHeight: number,
) {
  const width = CELL.width * DETAIL;
  const height = CELL.height * DETAIL;
  const pad = CELL.pad * DETAIL;
  const canvas = new OffscreenCanvas(width, height);
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) throw new Error("2D canvas missing");
  const atlas = new Float32Array(CELL.width * 10 * CELL.height);
  const perPixel = unitHeight / (height - pad * 2);
  for (let digit = 0; digit < 10; digit++) {
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.font = font;
    const box = pen.measureText(String(digit));
    const inkWidth = box.actualBoundingBoxLeft + box.actualBoundingBoxRight;
    const inkHeight = box.actualBoundingBoxAscent + box.actualBoundingBoxDescent;
    const tall = (height - pad * 2) / inkHeight;
    // Each digit is cut to fill its block; a one keeps some air so it still reads as a one.
    const wide = Math.min((width - pad * 2) / inkWidth, tall * 1.35);
    pen.setTransform(wide, 0, 0, tall, (width - inkWidth * wide) / 2, pad);
    pen.fillText(String(digit), box.actualBoundingBoxLeft, box.actualBoundingBoxAscent);
    const pixels = pen.getImageData(0, 0, width, height).data;
    const inside = new Uint8Array(width * height);
    for (let i = 0; i < inside.length; i++) inside[i] = pixels[i * 4 + 3] > 127 ? 1 : 0;
    const toInk = distance(inside, width, height, 1);
    const toAir = distance(inside, width, height, 0);
    for (let y = 0; y < CELL.height; y++)
      for (let x = 0; x < CELL.width; x++) {
        let sum = 0;
        for (let j = 0; j < DETAIL; j++)
          for (let i = 0; i < DETAIL; i++) {
            const at = (y * DETAIL + j) * width + x * DETAIL + i;
            sum += Math.sqrt(toInk[at]) - Math.sqrt(toAir[at]);
          }
        // Rows run bottom to top, the way the shader reads them.
        atlas[(CELL.height - 1 - y) * CELL.width * 10 + digit * CELL.width + x] =
          (sum / DETAIL ** 2) * perPixel;
      }
  }
  const half = [
    (CELL.width / (CELL.height - CELL.pad * 2)) * (unitHeight / 2),
    (CELL.height / (CELL.height - CELL.pad * 2)) * (unitHeight / 2),
  ] as const;
  const at = (digit: number, x: number, y: number) => {
    const column = Math.floor((x / half[0] / 2 + 0.5) * CELL.width);
    const row = Math.floor((y / half[1] / 2 + 0.5) * CELL.height);
    if (column < 0 || column >= CELL.width || row < 0 || row >= CELL.height) return 1;
    return atlas[row * CELL.width * 10 + digit * CELL.width + column];
  };
  field.upload(CELL.width * 10, CELL.height, atlas);
  return {
    /** Half size of a texture cell in world units, padding included. */
    half,
    /** How much of each grid cell the two digits cover; `flip` mirrors for a wall seen from its other side. */
    ink(pair: readonly [number, number], flip: boolean): Ink {
      const { across, up, cell } = GRID;
      const ink = new Float32Array(across * up);
      const samples = 6;
      for (let y = 0; y < up; y++)
        for (let x = 0; x < across; x++) {
          let inside = 0;
          for (let j = 0; j < samples; j++)
            for (let i = 0; i < samples; i++) {
              const px = (x + (i + 0.5) / samples - across / 2) * cell * (flip ? -1 : 1);
              const py = (y + (j + 0.5) / samples - up / 2) * cell;
              if (Math.min(at(pair[0], px + 0.6, py), at(pair[1], px - 0.6, py)) < 0) inside++;
            }
          ink[y * across + x] = inside / samples ** 2;
        }
      return ink;
    },
  };
}
