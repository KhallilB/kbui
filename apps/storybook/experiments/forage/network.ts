import type { Veins } from "./pipes";
import { linksOf, shortenTree } from "./ways";

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export type Spot = readonly [number, number];
/** Paving. Pipes may run under it unless it has to stay whole. */
export interface Patio extends Box {
  readonly keep: boolean;
}

export interface Land {
  readonly width: number;
  readonly height: number;
  /** Ground nothing can grow on, such as the page's own words. */
  readonly blocks: readonly Box[];
  /** The tap, then every bed. */
  readonly spots: readonly Spot[];
  /** Litres a minute each bed takes. */
  readonly needs: readonly number[];
  readonly patio: Patio;
  readonly gap?: number;
}

/** Growth habit. Searching feeds every path; settling starves all but the busiest. */
export interface Habit {
  /** Above 1, busy veins win. Below 1, quiet ones survive. */
  readonly greed: number;
  /** How freely water runs. More keeps thinner veins alive. */
  readonly ease: number;
}

const PATIO_COST = 14;
/** How firmly ground holds a vein; less makes straighter, tighter lines. */
const HOLD = 0.035;
/** A vein thinner than this has died back. */
export const ALIVE = 0.12;

/** Repeatable noise, so the same land always grows the same mesh. */
function dice(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

export const inBox = (box: Box, x: number, y: number, pad = 0) =>
  x > box.x - pad && x < box.x + box.width + pad && y > box.y - pad && y < box.y + box.height + pad;

/**
 * A slime mould's way of building a network (after Tero and others, 2010). Veins that carry more
 * grow wider, wide veins carry more, and unused ones die back.
 */
export function createNetwork(land: Land) {
  const { width, height, blocks, patio, needs } = land;
  const thirst = needs.reduce((sum, need) => sum + need, 0);
  const walls = patio.keep ? [...blocks, patio] : blocks;
  const gap = land.gap ?? 27;
  const roll = dice(7);
  const rise = gap * 0.866;
  const columns = Math.ceil(width / gap) + 1;
  const lines = Math.ceil(height / rise) + 1;
  const at = new Int32Array(columns * lines).fill(-1);
  const homeX: number[] = [];
  const homeY: number[] = [];
  for (let row = 0; row < lines; row++)
    for (let column = 0; column < columns; column++) {
      const x = (column + (row % 2) / 2 - 0.25 + (roll() - 0.5) * 0.62) * gap;
      const y = (row + (roll() - 0.5) * 0.62) * rise;
      if (x < 10 || y < 10 || x > width - 10 || y > height - 10) continue;
      if (blocks.some((box) => inBox(box, x, y, 9))) continue;
      at[row * columns + column] = homeX.length;
      homeX.push(x);
      homeY.push(y);
    }
  const count = homeX.length;
  const ends: number[] = [];
  const crosses = (a: number, b: number) =>
    [0.25, 0.5, 0.75].some((share) => {
      const x = homeX[a] + (homeX[b] - homeX[a]) * share;
      const y = homeY[a] + (homeY[b] - homeY[a]) * share;
      return blocks.some((box) => inBox(box, x, y, 5));
    });
  for (let row = 0; row < lines; row++)
    for (let column = 0; column < columns; column++) {
      const from = at[row * columns + column];
      if (from < 0) continue;
      const odd = row % 2;
      for (const [dx, dy] of [
        [1, 0],
        [odd, 1],
        [odd - 1, 1],
      ]) {
        const c = column + dx;
        const r = row + dy;
        if (c < 0 || c >= columns || r >= lines) continue;
        const to = at[r * columns + c];
        if (to >= 0 && !crosses(from, to)) ends.push(from, to);
      }
    }
  const edges = ends.length / 2;
  const end = Int32Array.from(ends);
  const cost = new Float32Array(edges);
  /** Vein thickness as drawn, 0 to 1. */
  const vein = new Float32Array(edges);
  /** How easily water runs through. It has no ceiling, so sharing a pipe always pays. */
  const wide = new Float32Array(edges);
  const x = Float32Array.from(homeX);
  const y = Float32Array.from(homeY);
  let nodes: number[] = [];
  let tree: Set<number> | null = null;
  let spots: readonly Spot[] = [];
  const pressure = new Float32Array(count);
  const pull = new Float32Array(edges);
  const diagonal = new Float32Array(count);
  const [residual, search, product, rhs] = Array.from({ length: 4 }, () => new Float32Array(count));

  const paved = (e: number) => {
    const [a, b] = [end[e * 2], end[e * 2 + 1]];
    return (
      patio.keep && inBox(patio, (homeX[a] + homeX[b]) / 2, (homeY[a] + homeY[b]) / 2, gap / 3)
    );
  };
  for (let e = 0; e < edges; e++) {
    const a = end[e * 2];
    const b = end[e * 2 + 1];
    cost[e] =
      (Math.hypot(homeX[a] - homeX[b], homeY[a] - homeY[b]) / gap) *
      (paved(e) ? PATIO_COST : 1) *
      (0.8 + roll() * 0.4);
    vein[e] = 0.16 + roll() * 0.2;
    wide[e] = vein[e] / 20;
  }
  const links = linksOf(count, end, (e) => {
    const [a, b] = [end[e * 2], end[e * 2 + 1]];
    return Math.hypot(homeX[a] - homeX[b], homeY[a] - homeY[b]) * (paved(e) ? PATIO_COST : 1);
  });

  // Growth may only reach ground connected to most of the page.
  const group = new Int32Array(count).fill(-1);
  const sizes: number[] = [];
  const touching: number[][] = Array.from({ length: count }, () => []);
  for (let e = 0; e < edges; e++) {
    touching[end[e * 2]].push(end[e * 2 + 1]);
    touching[end[e * 2 + 1]].push(end[e * 2]);
  }
  for (let start = 0; start < count; start++) {
    if (group[start] >= 0) continue;
    const queue = [start];
    group[start] = sizes.length;
    for (let i = 0; i < queue.length; i++)
      for (const next of touching[queue[i]])
        if (group[next] < 0) {
          group[next] = sizes.length;
          queue.push(next);
        }
    sizes.push(queue.length);
  }
  const main = sizes.indexOf(Math.max(...sizes));

  function place(next: readonly Spot[]) {
    spots = next;
    const taken = new Set<number>();
    const found = next.map(([tx, ty]) => {
      let best = 0;
      let nearest = Number.POSITIVE_INFINITY;
      for (let i = 0; i < count; i++) {
        const away = (homeX[i] - tx) ** 2 + (homeY[i] - ty) ** 2;
        if (away < nearest && group[i] === main && !taken.has(i)) {
          nearest = away;
          best = i;
        }
      }
      taken.add(best);
      return best;
    });
    nodes = found;
    tree = null;
  }
  place(land.spots);

  /** Conjugate gradients, warm-started from the last answer. */
  function solve(p: Float32Array, rounds: number) {
    diagonal.fill(1e-6);
    for (let e = 0; e < edges; e++) {
      const k = (wide[e] + 1e-5) / cost[e];
      pull[e] = k;
      diagonal[end[e * 2]] += k;
      diagonal[end[e * 2 + 1]] += k;
    }
    const spread = (from: Float32Array, into: Float32Array) => {
      into.fill(0);
      for (let e = 0; e < edges; e++) {
        const a = end[e * 2];
        const b = end[e * 2 + 1];
        const flow = pull[e] * (from[a] - from[b]);
        into[a] += flow;
        into[b] -= flow;
      }
    };
    spread(p, product);
    let energy = 0;
    for (let i = 0; i < count; i++) {
      residual[i] = rhs[i] - product[i];
      search[i] = residual[i] / diagonal[i];
      energy += residual[i] * search[i];
    }
    for (let round = 0; round < rounds && energy > 1e-9; round++) {
      spread(search, product);
      let along = 0;
      for (let i = 0; i < count; i++) along += search[i] * product[i];
      if (along <= 0) break;
      const stride = energy / along;
      let left = 0;
      for (let i = 0; i < count; i++) {
        p[i] += stride * search[i];
        residual[i] -= stride * product[i];
        left += (residual[i] * residual[i]) / diagonal[i];
      }
      const keep = left / energy;
      energy = left;
      for (let i = 0; i < count; i++) search[i] = residual[i] / diagonal[i] + keep * search[i];
    }
  }

  return {
    count,
    edges,
    end,
    vein,
    x,
    y,
    get spots() {
      return nodes;
    },
    place,
    /** Water leaves the tap for every bed at once, then every vein adapts. Returns the largest change. */
    step({ greed, ease }: Habit, pace = 0.1, rounds = 26) {
      rhs.fill(0);
      for (const [i, need] of needs.entries()) rhs[nodes[i + 1]] -= need / thirst;
      rhs[nodes[0]] = 1;
      solve(pressure, rounds);
      let change = 0;
      for (let e = 0; e < edges; e++) {
        const flow = pull[e] * Math.abs(pressure[end[e * 2]] - pressure[end[e * 2 + 1]]);
        wide[e] += (Math.min(2, flow) ** greed - wide[e]) * pace;
        const busy = (Math.min(2, flow) * ease) ** greed;
        const move = (busy / (1 + busy) - vein[e]) * pace;
        vein[e] += move;
        if (Math.abs(move) > change) change = Math.abs(move);
      }
      return change;
    },
    /**
     * Cuts out one detour once the veins have settled; the mould then regrows along what is left.
     * Returns false when there is nothing left to cut.
     */
    shorten() {
      const before = tree ?? new Set([...vein.keys()].filter((e) => vein[e] >= ALIVE));
      const next = shortenTree(links, before, nodes, 1);
      const same = tree?.size === next.size && [...next].every((e) => tree?.has(e));
      tree = next;
      for (let e = 0; e < edges; e++) wide[e] = next.has(e) ? Math.max(wide[e], 0.1) : 0;
      return !same;
    },
    /** Veins pull tight like wet string, but never across the page's words or a patio that has to stay whole. */
    relax(rounds = 2) {
      const [sumX, sumY, weight] = [residual, search, diagonal];
      for (let round = 0; round < rounds; round++) {
        for (let i = 0; i < count; i++) {
          sumX[i] = homeX[i] * HOLD;
          sumY[i] = homeY[i] * HOLD;
          weight[i] = HOLD;
        }
        for (let e = 0; e < edges; e++) {
          const a = end[e * 2];
          const b = end[e * 2 + 1];
          const w = vein[e] * vein[e];
          sumX[a] += x[b] * w;
          sumY[a] += y[b] * w;
          sumX[b] += x[a] * w;
          sumY[b] += y[a] * w;
          weight[a] += w;
          weight[b] += w;
        }
        for (let i = 0; i < count; i++) {
          let nx = x[i] + (sumX[i] / weight[i] - x[i]) * 0.55;
          let ny = y[i] + (sumY[i] / weight[i] - y[i]) * 0.55;
          for (const box of walls) {
            // A vein that had to start on the patio may stay there.
            if (!inBox(box, nx, ny, 9) || inBox(box, homeX[i], homeY[i], 9)) continue;
            const sides = [
              nx - box.x + 9,
              box.x + box.width + 9 - nx,
              ny - box.y + 9,
              box.y + box.height + 9 - ny,
            ];
            const side = sides.indexOf(Math.min(...sides));
            if (side === 0) nx = box.x - 9;
            if (side === 1) nx = box.x + box.width + 9;
            if (side === 2) ny = box.y - 9;
            if (side === 3) ny = box.y + box.height + 9;
          }
          x[i] = nx;
          y[i] = ny;
        }
        for (const [i, node] of nodes.entries()) {
          x[node] = spots[i][0];
          y[node] = spots[i][1];
        }
      }
    },
    /** The living veins, ready to be read as pipes. */
    veins(): Veins {
      return { x, y, end, alive: Array.from(vein, (thick) => thick >= ALIVE), spots: nodes };
    },
  };
}
export type Network = ReturnType<typeof createNetwork>;

export const SEARCH: Habit = { greed: 0.62, ease: 9 };
export const SETTLE: Habit = { greed: 1.65, ease: 10 };
