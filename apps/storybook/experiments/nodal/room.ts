import { clamp } from "../kit/math";

/** Metres. */
export interface Room {
  readonly width: number;
  readonly depth: number;
}
/** Share of the way across the room and down it; the front wall is 0. */
export type Spot = readonly [number, number];

/** The bass notes this tool looks at, in hertz. */
export const HEARD = { min: 25, max: 200 };
export const SIZE = 96;
const SOUND = 343;
const HEIGHT = 2.4;
const SPEAKER_HEIGHT = 0.9;
const EAR_HEIGHT = 1.1;
/** Seconds for a sound to die away in an ordinary furnished room. */
const DECAY = 0.45;
/** Small speakers fade below about here. */
const SPEAKER_LOW = 45;
/** Standing waves above this add almost nothing below 200 Hz. */
const HIGHEST = 330;

interface Wave {
  readonly across: number;
  readonly down: number;
  readonly hertz: number;
  readonly weight: number;
}

/** Every standing wave of a box-shaped room, weighted by how the two heights meet it. */
function wavesOf({ width, depth }: Room): Wave[] {
  const waves: Wave[] = [];
  const count = (size: number) => Math.ceil((2 * size * HIGHEST) / SOUND);
  for (let up = 0; up <= count(HEIGHT); up++)
    for (let down = 0; down <= count(depth); down++)
      for (let across = 0; across <= count(width); across++) {
        const hertz = (SOUND / 2) * Math.hypot(across / width, down / depth, up / HEIGHT);
        if (hertz > HIGHEST) continue;
        const double = (n: number) => (n ? 2 : 1);
        const weight =
          double(across) *
          double(down) *
          double(up) *
          Math.cos((up * Math.PI * SPEAKER_HEIGHT) / HEIGHT) *
          Math.cos((up * Math.PI * EAR_HEIGHT) / HEIGHT);
        waves.push({ across, down, hertz, weight });
      }
  return waves;
}

/** How strongly a wave answers a note: large near its own pitch, with a lag. */
function answer(wave: Wave, hertz: number): [number, number] {
  const real = wave.hertz ** 2 - hertz ** 2;
  const imaginary = (2.2 / DECAY) * hertz;
  const size = real * real + imaginary * imaginary;
  return [real / size, -imaginary / size];
}

const shape = (wave: Wave, [x, y]: Spot) =>
  Math.cos(wave.across * Math.PI * x) * Math.cos(wave.down * Math.PI * y);

const speaker = (hertz: number) => {
  const ratio = (hertz / SPEAKER_LOW) ** 2;
  return ratio / Math.sqrt(1 + ratio * ratio);
};

/** Notes by waves, worked out once and shared by every spot that is tried. */
function answersOf(waves: readonly Wave[], notes: readonly number[]) {
  const table = new Float64Array(notes.length * waves.length * 2);
  let at = 0;
  for (const note of notes)
    for (const wave of waves) {
      const [real, imaginary] = answer(wave, note);
      table[at++] = real * wave.weight;
      table[at++] = imaginary * wave.weight;
    }
  return table;
}

function levels(
  waves: readonly Wave[],
  table: Float64Array,
  notes: readonly number[],
  from: Spot,
  to: Spot,
) {
  const meet = Float64Array.from(waves, (wave) => shape(wave, from) * shape(wave, to));
  const out = new Float32Array(notes.length);
  let at = 0;
  let sum = 0;
  for (let n = 0; n < notes.length; n++) {
    let real = 0;
    let imaginary = 0;
    for (let w = 0; w < meet.length; w++) {
      real += table[at++] * meet[w];
      imaginary += table[at++] * meet[w];
    }
    out[n] = 20 * Math.log10(Math.hypot(real, imaginary) * speaker(notes[n]) + 1e-9);
    sum += out[n];
  }
  for (let n = 0; n < out.length; n++) out[n] -= sum / out.length;
  return out;
}

const NOTES = Array.from({ length: HEARD.max - HEARD.min + 1 }, (_, i) => HEARD.min + i);

/** Loudness at the chair for every note, in dB against its own average. */
export function curveAt(room: Room, from: Spot, chair: Spot) {
  const waves = wavesOf(room);
  return levels(waves, answersOf(waves, NOTES), NOTES, from, chair);
}

/** Typical distance from even, in dB. */
export function spreadOf(curve: Float32Array) {
  return Math.sqrt(curve.reduce((sum, level) => sum + level * level, 0) / curve.length);
}

/** Metres to keep between things and walls. */
export const CLEAR = { wall: 0.3, chair: 0.8 };

/** Tries the speaker everywhere in front of the chair. Null when nowhere is clearly better. */
export function betterSpot(room: Room, now: Spot, chair: Spot): Spot | null {
  const waves = wavesOf(room);
  const table = answersOf(waves, NOTES);
  const score = (spot: Spot) => spreadOf(levels(waves, table, NOTES, spot, chair));
  const tries = 11;
  const along = (i: number, size: number) =>
    (CLEAR.wall + (i / (tries - 1)) * (size - CLEAR.wall * 2)) / size;
  let best: Spot | null = null;
  let least = score(now) - 0.25;
  for (let i = 0; i < tries * tries; i++) {
    const spot: Spot = [along(i % tries, room.width), along(Math.floor(i / tries), room.depth)];
    if (spot[1] >= chair[1] || metresBetween(room, spot, chair) < CLEAR.chair) continue;
    const spread = score(spot);
    if (spread >= least) continue;
    best = spot;
    least = spread;
  }
  return best;
}

export const metresBetween = (room: Room, a: Spot, b: Spot) =>
  Math.hypot((a[0] - b[0]) * room.width, (a[1] - b[1]) * room.depth);

/** Where the room sits on the square plate, 0 to 1. */
export function planOf({ width, depth }: Room) {
  const scale = 0.86 / Math.max(width, depth);
  const plan = { width: width * scale, height: depth * scale };
  return { ...plan, x: (1 - plan.width) / 2, y: (1 - plan.height) / 2, metre: scale };
}

/** How far the air moves at each place on the plate for one note, 0 to about 1. */
export function fieldOf(
  room: Room,
  from: Spot,
  hertz: number,
  out = new Float32Array(SIZE * SIZE),
) {
  const plan = planOf(room);
  const waves = wavesOf(room);
  const downs = Math.max(...waves.map((wave) => wave.down)) + 1;
  const across = new Float64Array(downs * SIZE * 2);
  const along = (i: number, start: number, size: number) =>
    clamp(((i + 0.5) / SIZE - start) / size) * Math.PI;
  for (const wave of waves) {
    const [real, imaginary] = answer(wave, hertz);
    const pull = wave.weight * shape(wave, from);
    for (let column = 0; column < SIZE; column++) {
      const height = pull * Math.cos(wave.across * along(column, plan.x, plan.width));
      const at = (wave.down * SIZE + column) * 2;
      across[at] += real * height;
      across[at + 1] += imaginary * height;
    }
  }
  let energy = 0;
  let inside = 0;
  for (let row = 0; row < SIZE; row++) {
    const y = along(row, plan.y, plan.height);
    const turns = Float64Array.from({ length: downs }, (_, down) => Math.cos(down * y));
    for (let column = 0; column < SIZE; column++) {
      let real = 0;
      let imaginary = 0;
      for (let down = 0; down < downs; down++) {
        const at = (down * SIZE + column) * 2;
        real += across[at] * turns[down];
        imaginary += across[at + 1] * turns[down];
      }
      const moved = Math.hypot(real, imaginary);
      out[row * SIZE + column] = moved;
      const x = (column + 0.5) / SIZE;
      const down = (row + 0.5) / SIZE;
      if (Math.abs(x - 0.5) > plan.width / 2 || Math.abs(down - 0.5) > plan.height / 2) continue;
      energy += moved * moved;
      inside++;
    }
  }
  const scale = 1 / (1.6 * Math.sqrt(energy / Math.max(1, inside)) || 1);
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1.6, out[i] * scale);
  return out;
}

/** Reads a square grid smoothly; x and y run 0 to 1 from the top left. */
export function sample(grid: Float32Array, x: number, y: number) {
  const gx = Math.min(SIZE - 1.001, Math.max(0, x * SIZE - 0.5));
  const gy = Math.min(SIZE - 1.001, Math.max(0, y * SIZE - 0.5));
  const ix = gx | 0;
  const iy = gy | 0;
  const fx = gx - ix;
  const fy = gy - iy;
  const at = iy * SIZE + ix;
  return (
    (grid[at] * (1 - fx) + grid[at + 1] * fx) * (1 - fy) +
    (grid[at + SIZE] * (1 - fx) + grid[at + SIZE + 1] * fx) * fy
  );
}

/** Signed distance to the walls on a square grid; negative inside. */
export function edgeOf(room: Room, size: number) {
  const plan = planOf(room);
  const corner = 0.012;
  const field = new Float32Array(size * size);
  for (let i = 0; i < field.length; i++) {
    const x = Math.abs(((i % size) + 0.5) / size - 0.5) - plan.width / 2 + corner;
    const y = Math.abs((Math.floor(i / size) + 0.5) / size - 0.5) - plan.height / 2 + corner;
    field[i] = Math.hypot(Math.max(x, 0), Math.max(y, 0)) + Math.min(Math.max(x, y), 0) - corner;
  }
  return field;
}
