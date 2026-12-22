import { describe, expect, test } from "bun:test";
import { ALIVE, createNetwork, inBox, SEARCH, SETTLE } from "./network";
import { planPipes } from "./pipes";

const spots = [
  [80, 260],
  [420, 60],
  [700, 120],
  [120, 460],
  [400, 460],
  [720, 430],
] as const;
const needs = [6, 4, 2, 5, 3];
const blocks = [{ x: 220, y: 180, width: 160, height: 100 }];
const patio = { x: 520, y: 0, width: 80, height: 400 };
function grow(keep = false, gap = 30) {
  const net = createNetwork({
    width: 800,
    height: 520,
    blocks,
    spots,
    needs,
    patio: { ...patio, keep },
    gap,
  });
  for (let i = 0; i < 60; i++) net.step(SEARCH);
  for (let i = 0; i < 260; i++) net.step(SETTLE);
  while (net.shorten());
  for (let i = 0; i < 100; i++) net.step(SETTLE);
  net.relax(200);
  return net;
}
const middles = (net: ReturnType<typeof grow>) =>
  [...net.vein].flatMap((vein, e) => {
    const [a, b] = [net.end[e * 2], net.end[e * 2 + 1]];
    return vein < ALIVE
      ? []
      : [[(net.x[a] + net.x[b]) / 2, (net.y[a] + net.y[b]) / 2, vein] as const];
  });

describe("network", () => {
  test("waters every bed and dies back everywhere else, on coarse and fine ground", () => {
    for (const gap of [24, 30, 38]) {
      const net = grow(false, gap);
      expect(planPipes(net.veins(), needs, 20, 20).dry).toEqual([]);
      expect(middles(net).length).toBeLessThan(net.edges * 0.15);
    }
  });
  test("lays little more pipe than the shortest straight joins", () => {
    let shortest = 0;
    const joined = new Set([0]);
    while (joined.size < spots.length) {
      const [length, next] = spots
        .flatMap((spot, i) =>
          joined.has(i)
            ? []
            : [...joined].map((j): [number, number] => [
                Math.hypot(spot[0] - spots[j][0], spot[1] - spots[j][1]),
                i,
              ]),
        )
        .sort((a, b) => a[0] - b[0])[0];
      joined.add(next);
      shortest += length;
    }
    const laid = planPipes(grow().veins(), needs, 40, 1).runs;
    expect(laid.reduce((sum, { metres }) => sum + metres, 0)).toBeLessThan(shortest * 1.12);
  });
  test("veins are thickest at the tap, where all the water passes", () => {
    const net = grow();
    const near = middles(net).filter(([x, y]) => Math.hypot(x - 80, y - 260) < 40);
    const most = Math.max(...middles(net).map(([, , vein]) => vein));
    expect(Math.max(...near.map(([, , vein]) => vein))).toBeGreaterThan(most * 0.9);
  });
  test("no living vein crosses the words", () => {
    for (const [x, y] of middles(grow())) expect(inBox(blocks[0], x, y)).toBe(false);
  });
  test("goes round the patio only when it has to stay whole", () => {
    const under = (keep: boolean) =>
      middles(grow(keep)).filter(([x, y]) => inBox(patio, x, y, -8)).length;
    expect(under(false)).toBeGreaterThan(0);
    expect(under(true)).toBe(0);
  });
});
