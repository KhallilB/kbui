/** A network as neighbours: every node lists where it leads, through which edge, and how far. */
export interface Links {
  readonly at: readonly (readonly [node: number, edge: number, length: number])[][];
  /** Two nodes per edge. */
  readonly end: ArrayLike<number>;
}

export function linksOf(
  count: number,
  end: ArrayLike<number>,
  lengthOf: (edge: number) => number,
): Links {
  const at: [number, number, number][][] = Array.from({ length: count }, () => []);
  for (let edge = 0; edge < end.length / 2; edge++) {
    const [a, b] = [end[edge * 2], end[edge * 2 + 1]];
    const length = lengthOf(edge);
    at[a].push([b, edge, length]);
    at[b].push([a, edge, length]);
  }
  return { at, end };
}

export interface Ways {
  readonly away: Float64Array;
  /** The step that leads back toward the start; -1 at a start or out of reach. */
  readonly back: Int32Array;
  readonly through: Int32Array;
}

/** Shortest ways from any of the starts, over the edges that are allowed. */
export function waysFrom(
  { at }: Links,
  starts: Iterable<number>,
  allowed: (edge: number) => boolean = () => true,
): Ways {
  const away = new Float64Array(at.length).fill(Number.POSITIVE_INFINITY);
  const back = new Int32Array(at.length).fill(-1);
  const through = new Int32Array(at.length).fill(-1);
  const heap: [far: number, node: number][] = [];
  const push = (far: number, node: number) => {
    let i = heap.push([far, node]) - 1;
    for (let up = (i - 1) >> 1; i > 0 && heap[up][0] > heap[i][0]; i = up, up = (i - 1) >> 1)
      [heap[up], heap[i]] = [heap[i], heap[up]];
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (!heap.length || !last) return top;
    heap[0] = last;
    for (let i = 0; ; ) {
      let least = i;
      for (const side of [i * 2 + 1, i * 2 + 2])
        if (side < heap.length && heap[side][0] < heap[least][0]) least = side;
      if (least === i) return top;
      [heap[least], heap[i]] = [heap[i], heap[least]];
      i = least;
    }
  };
  for (const start of starts) {
    away[start] = 0;
    push(0, start);
  }
  while (heap.length) {
    const [far, node] = pop();
    if (far > away[node]) continue;
    for (const [to, edge, length] of at[node]) {
      if (!allowed(edge) || far + length >= away[to]) continue;
      away[to] = far + length;
      back[to] = node;
      through[to] = edge;
      push(away[to], to);
    }
  }
  return { away, back, through };
}

const joins = (links: Links, tree: ReadonlySet<number>, node: number) =>
  links.at[node].filter(([, edge]) => tree.has(edge));

/** Removes loops and every twig that ends nowhere useful. */
function prune(links: Links, tree: ReadonlySet<number>, spots: readonly number[]) {
  const ways = waysFrom(links, [spots[0]], (edge) => tree.has(edge));
  const kept = new Set<number>();
  for (const spot of spots)
    for (let node = spot; ways.back[node] >= 0; node = ways.back[node])
      kept.add(ways.through[node]);
  return kept;
}

/**
 * Shortens a tree that joins `spots` by cutting one stretch at a time and joining the two halves
 * where they are closest. Never makes it longer. `most` limits how many cuts one call makes.
 */
export function shortenTree(
  links: Links,
  from: ReadonlySet<number>,
  spots: readonly number[],
  most = 12,
): Set<number> {
  let tree = prune(links, from, spots);
  for (let again = true, rounds = 0; again && rounds < most; rounds++) {
    again = false;
    const isKey = (node: number) => spots.includes(node) || joins(links, tree, node).length !== 2;
    const tried = new Set<number>();
    for (const start of tree) {
      if (tried.has(start)) continue;
      // Follow the stretch both ways until a bed or a fork.
      const stretch = new Map<number, number>();
      for (const first of [links.end[start * 2], links.end[start * 2 + 1]]) {
        let node = first;
        let edge = start;
        for (;;) {
          const step = links.at[node].find(([, each]) => each === edge);
          stretch.set(edge, step?.[2] ?? 0);
          if (isKey(node)) break;
          const next = joins(links, tree, node).find(([, each]) => each !== edge);
          if (!next) break;
          [node, edge] = next;
        }
      }
      for (const edge of stretch.keys()) tried.add(edge);
      const old = [...stretch.values()].reduce((sum, length) => sum + length, 0);
      const rest = new Set([...tree].filter((edge) => !stretch.has(edge)));
      const near = waysFrom(links, [spots[0]], (edge) => rest.has(edge));
      const half = links.at.flatMap((_, node) => (Number.isFinite(near.away[node]) ? [node] : []));
      const lost = spots.find((spot) => !Number.isFinite(near.away[spot]));
      if (lost === undefined) continue;
      const other = waysFrom(links, [lost], (edge) => rest.has(edge));
      const ways = waysFrom(links, half);
      let best = -1;
      for (let node = 0; node < other.away.length; node++)
        if (Number.isFinite(other.away[node]) && (best < 0 || ways.away[node] < ways.away[best]))
          best = node;
      if (best < 0 || ways.away[best] > old - 1e-6) continue;
      for (let node = best; ways.back[node] >= 0; node = ways.back[node])
        rest.add(ways.through[node]);
      tree = prune(links, rest, spots);
      again = true;
      break;
    }
  }
  return tree;
}
