import { linksOf, waysFrom } from "./ways";

/** Garden pipe sizes in millimetres, and the most litres a minute each one carries well. */
const SIZES = [
  { size: 13, carries: 6 },
  { size: 19, carries: 16 },
  { size: 25, carries: Number.POSITIVE_INFINITY },
] as const;
export type Size = (typeof SIZES)[number]["size"];

/** Splits beds into turns the tap can feed at once, thirstiest first. */
export function turnsFor(needs: readonly number[], flow: number): number[][] {
  const turns: { beds: number[]; left: number }[] = [];
  const order = needs.map((_, bed) => bed).sort((a, b) => needs[b] - needs[a]);
  for (const bed of order) {
    const turn = turns.find(({ left }) => left >= needs[bed]);
    if (turn) {
      turn.beds.push(bed);
      turn.left -= needs[bed];
    } else turns.push({ beds: [bed], left: flow - needs[bed] });
  }
  return turns.map(({ beds }) => beds.sort((a, b) => a - b));
}

export interface Veins {
  readonly x: ArrayLike<number>;
  readonly y: ArrayLike<number>;
  /** Two nodes per vein. */
  readonly end: ArrayLike<number>;
  readonly alive: readonly boolean[];
  /** Nodes of the tap, then every bed. */
  readonly spots: readonly number[];
}

export interface PipePlan {
  /** Thickest first. `path` is SVG, in the network's own pixels. */
  readonly runs: readonly { size: Size; metres: number; path: string }[];
  readonly joints: number;
  readonly turns: readonly (readonly number[])[];
  /** Beds that no pipe reaches. */
  readonly dry: readonly number[];
}

/** Reads a grown network as pipes: the way from the tap to each bed, sized for its busiest turn. */
export function planPipes(
  { x, y, end, alive, spots }: Veins,
  needs: readonly number[],
  flow: number,
  pixelsPerMetre: number,
): PipePlan {
  const [tap, ...beds] = spots;
  const links = linksOf(x.length, end, (e) => {
    const [a, b] = [end[e * 2], end[e * 2 + 1]];
    return Math.hypot(x[a] - x[b], y[a] - y[b]);
  });
  const ways = waysFrom(links, [tap], (vein) => alive[vein]);

  const turns = turnsFor(needs, flow);
  const turnOf = needs.map((_, bed) => turns.findIndex((turn) => turn.includes(bed)));
  const pipes = new Map<number, { from: number; to: number; length: number; load: number[] }>();
  const dry: number[] = [];
  for (const [bed, node] of beds.entries()) {
    if (!Number.isFinite(ways.away[node])) dry.push(bed);
    for (let to = node; ways.back[to] >= 0; to = ways.back[to]) {
      const [from, vein] = [ways.back[to], ways.through[to]];
      const length = ways.away[to] - ways.away[from];
      const pipe = pipes.get(vein) ?? { from, to, length, load: turns.map(() => 0) };
      pipe.load[turnOf[bed]] += needs[bed];
      pipes.set(vein, pipe);
    }
  }

  const children = new Map<number, number>();
  for (const { from } of pipes.values()) children.set(from, (children.get(from) ?? 0) + 1);
  // A plain pipe has one way on. Every further way, or a bed on the way, takes a joint.
  const joints = [...children].reduce(
    (sum, [node, count]) => sum + count - (beds.includes(node) ? 0 : 1),
    0,
  );
  const runs = SIZES.map(({ size, carries }, i) => {
    const least = SIZES[i - 1]?.carries ?? 0;
    let length = 0;
    let path = "";
    for (const pipe of pipes.values()) {
      const busiest = Math.max(...pipe.load);
      if (busiest <= least || busiest > carries) continue;
      length += pipe.length;
      path += `M${x[pipe.from].toFixed(1)} ${y[pipe.from].toFixed(1)}L${x[pipe.to].toFixed(1)} ${y[pipe.to].toFixed(1)}`;
    }
    return { size, metres: length / pixelsPerMetre, path };
  });
  return { runs: runs.filter(({ path }) => path).reverse(), joints, turns, dry };
}
