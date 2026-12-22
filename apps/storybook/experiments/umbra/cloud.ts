/** Cells across, cells up. Cells are cubes, so the cloud is as deep as it is wide. */
export const GRID = { across: 20, up: 16, cell: 0.12 };

/** Marks an empty cell that a thread passes through. */
export const THREAD = 64;

function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(items: T[], next: () => number) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** Share of each cell that is ink, `[up * across]`, bottom row first. */
export type Ink = Float32Array;

/**
 * The fewest fragments whose two shadows are the two numbers. In every layer each inked
 * column needs one fragment somewhere along the light, so its depth is free to be random.
 */
export function scatter(front: Ink, side: Ink, seed: number) {
  const { across, up } = GRID;
  const next = random(seed);
  const cloud = new Uint8Array(across * up * across);
  for (let y = 0; y < up; y++) {
    const read = (ink: Ink) => {
      const inked: number[] = [];
      const whole: number[] = [];
      for (let i = 0; i < across; i++) {
        const share = ink[y * across + i];
        if (share > 0.02) inked.push(i);
        if (share > 0.985) whole.push(i);
      }
      const best = [...inked].sort((a, b) => ink[y * across + b] - ink[y * across + a]).slice(0, 2);
      return { inked: shuffle(inked, next), whole: shuffle(whole, next), best };
    };
    const x = read(front);
    const z = read(side);
    const put = (cellX: number, cellZ: number) => {
      cloud[(cellZ * up + y) * across + cellX] = 255;
    };
    // A cut cell is backed by a whole one, or by the two fullest, so no cut shows in the other shadow.
    x.inked.forEach((cellX, i) => {
      if (z.whole.length) put(cellX, z.whole[i % z.whole.length]);
      else for (const cellZ of z.best) put(cellX, cellZ);
    });
    z.inked.forEach((cellZ, i) => {
      if (!x.whole.length) {
        for (const cellX of x.best) put(cellX, cellZ);
        return;
      }
      if (x.whole.some((cellX) => cloud[(cellZ * up + y) * across + cellX])) return;
      put(x.whole[(i * 7 + 3) % x.whole.length], cellZ);
    });
  }
  // Each column of fragments hangs from one thread, marked in the empty cells above it.
  for (let i = 0; i < across * across; i++) {
    const column = (y: number) => (Math.floor(i / across) * up + y) * across + (i % across);
    let hanging = false;
    for (let y = 0; y < up; y++) {
      if (cloud[column(y)] === 255) hanging = true;
      else if (hanging) cloud[column(y)] = THREAD;
    }
  }
  return cloud;
}
