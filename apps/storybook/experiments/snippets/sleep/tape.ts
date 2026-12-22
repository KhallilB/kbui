import { clamp, mix } from "../../kit/math";
import { HUB } from "./timer";

/** Where the tape runs over the deck, in cm. Every wheel turns the same way. */
export type Point = readonly [number, number];
interface Wheel {
  c: Point;
  r: number;
}
export type Run =
  | { kind: "line"; from: Point; along: Point; long: number; s: number }
  | { kind: "arc"; c: Point; r: number; start: number; sweep: number; long: number; s: number };

export const SUPPLY: Point = [-9, 4];
export const TAKE_UP: Point = [10.6, 5.5];
const RIGHT: Wheel = { c: [13.2, -11.2], r: 1.12 };
const LEFT: Point = [-15.2, -11.2];
const HEAD = 1.2;
const TURN = Math.PI * 2;
const positive = (angle: number) => ((angle % TURN) + TURN) % TURN;

/** The straight run that leaves one wheel and meets the next on the same side. */
function tangent(from: Wheel, to: Wheel) {
  const dx = to.c[0] - from.c[0];
  const dy = to.c[1] - from.c[1];
  const apart = Math.hypot(dx, dy);
  const grow = to.r - from.r;
  const angle = Math.atan2(dy, dx) - Math.asin(clamp(grow / apart, -1, 1));
  const along: Point = [Math.cos(angle), Math.sin(angle)];
  const out: Point = [along[1], -along[0]];
  return {
    from: [from.c[0] + from.r * out[0], from.c[1] + from.r * out[1]] as Point,
    along,
    long: Math.sqrt(Math.max(1e-3, apart * apart - grow * grow)),
    leaves: Math.atan2(out[1], out[0]),
  };
}

export interface Path {
  runs: Run[];
  end: number;
  /** Where the free end waits before the tape is threaded. */
  rest: number;
  toRoller: number;
  /** Tape moved when it reaches the far reel, and when sound reaches the head. */
  threaded: number;
  heard: number;
  toHub: number;
  lead: number;
  roller: Point;
}

/** `sway` is the tension arm, which carries the left roller. */
export function pathFor(supply: number, takeUp: number, sway: number, nudge: number): Path {
  const roller: Point = [LEFT[0] - sway * 1.1, LEFT[1] - sway * 0.7];
  const pack = { c: SUPPLY, r: supply };
  const left = { c: roller, r: 1.12 };
  const far = { c: TAKE_UP, r: Math.max(HUB, takeUp) + 0.03 };
  const [first, second, third] = [tangent(pack, left), tangent(left, RIGHT), tangent(RIGHT, far)];
  const runs: Run[] = [];
  let s = 0;
  const line = ({ from, along, long }: ReturnType<typeof tangent>) => {
    runs.push({ kind: "line", from, along, long, s });
    s += long;
  };
  const arc = ({ c, r }: Wheel, start: number, sweep: number) => {
    runs.push({ kind: "arc", c, r, start, sweep, long: sweep * r, s });
    s += sweep * r;
  };
  line(first);
  const toRoller = s;
  arc(left, first.leaves, positive(second.leaves - first.leaves));
  const heads = s;
  const toHead = heads + (HEAD - second.from[0]);
  line(second);
  arc(RIGHT, second.leaves, positive(third.leaves - second.leaves));
  line(third);
  const toHub = s;
  arc(far, third.leaves, TURN * 0.92);
  const rest = heads + 2.2 + nudge;
  const threaded = s - rest;
  return {
    runs,
    end: s,
    rest,
    toRoller,
    threaded,
    heard: threaded + (toHead - toRoller) + 1,
    toHub,
    lead: Math.max(1.2, Math.min(4, first.long - 0.5)),
    roller,
  };
}

/** The part of the path the tape has reached, packed for the shader, its free end curling. */
export function reach(path: Path, moved: number, speed: number, sway: number) {
  const tip = Math.min(path.end, path.rest + moved);
  const free = tip < path.end - 0.5;
  const curl = free ? Math.min(mix(4.2, 2.2, clamp(Math.abs(speed) / 36)), tip * 0.4) : 0;
  const cut = tip - curl;
  const packed: number[] = [];
  let end: [number, number, number, number] = [0, 0, 1, 0];
  for (const run of path.runs) {
    if (run.s >= cut) break;
    const long = Math.min(run.long, cut - run.s);
    if (run.kind === "arc") {
      const sweep = long / run.r;
      const at = run.start + sweep;
      packed.push(run.c[0], run.c[1], run.r, run.start, sweep, run.s, 1, 0);
      end = [
        run.c[0] + run.r * Math.cos(at),
        run.c[1] + run.r * Math.sin(at),
        -Math.sin(at),
        Math.cos(at),
      ];
    } else {
      const { from, along } = run;
      packed.push(from[0], from[1], along[0], along[1], long, run.s, 0, 0);
      end = [from[0] + along[0] * long, from[1] + along[1] * long, along[0], along[1]];
    }
  }
  if (curl) {
    const r = 1 / clamp(0.3 - speed * 0.004 + sway * 0.1, 0.06, 0.34);
    packed.push(
      end[0] - end[3] * r,
      end[1] + end[2] * r,
      r,
      Math.atan2(-end[2], end[3]),
      curl / r,
      cut,
      1,
      0,
    );
  }
  const count = packed.length / 8;
  while (packed.length < 96) packed.push(0);
  return { packed, count, tip, free, end };
}

/** The same path as an SVG line, y down. */
export function drawPath(path: Path) {
  const at = (x: number, y: number) => `${x.toFixed(2)} ${(-y).toFixed(2)}`;
  let line = "";
  for (const run of path.runs) {
    if (run.kind === "line") {
      const { from, along, long } = run;
      if (!line) line = `M${at(from[0], from[1])}`;
      line += `L${at(from[0] + along[0] * long, from[1] + along[1] * long)}`;
      continue;
    }
    const parts = Math.ceil(run.sweep / 2);
    for (let i = 1; i <= parts; i++) {
      const angle = run.start + (run.sweep * i) / parts;
      const r = run.r.toFixed(2);
      line += `A${r} ${r} 0 0 0 ${at(run.c[0] + run.r * Math.cos(angle), run.c[1] + run.r * Math.sin(angle))}`;
    }
  }
  return line;
}
