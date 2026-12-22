import { describe, expect, test } from "bun:test";
import { type Links, linksOf, shortenTree, waysFrom } from "./ways";

/** A square grid of nodes, one apart. */
function grid(size: number): Links {
  const ends: number[] = [];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      if (x + 1 < size) ends.push(y * size + x, y * size + x + 1);
      if (y + 1 < size) ends.push(y * size + x, (y + 1) * size + x);
    }
  return linksOf(size * size, ends, () => 1);
}
const lengthOf = (tree: ReadonlySet<number>) => tree.size;

describe("waysFrom", () => {
  test("finds the shortest way, from whichever start is nearer", () => {
    const ways = waysFrom(grid(6), [0, 35]);
    expect(ways.away[5]).toBe(5);
    expect(ways.away[34]).toBe(1);
  });
});

describe("shortenTree", () => {
  const links = grid(9);
  const vein = (a: number, b: number) => links.at[a].find(([node]) => node === b)?.[1] ?? -1;
  const line = (...nodes: number[]) =>
    nodes.slice(1).flatMap((node, i) => {
      const path = [];
      const stride = Math.abs(node - nodes[i]) % 9 ? 1 : 9;
      const way = Math.sign(node - nodes[i]) * stride;
      for (let at = nodes[i]; at !== node; at += way) path.push(vein(at, at + way));
      return path;
    });
  // From the corner, two beds side by side at the far end, each with a pipe of its own.
  const wasteful = new Set([...line(0, 8, 44), ...line(0, 36, 43)]);
  test("shares a pipe where two run side by side", () => {
    const tree = shortenTree(links, wasteful, [0, 44, 43]);
    expect(lengthOf(tree)).toBe(12);
    const ways = waysFrom(links, [0], (edge) => tree.has(edge));
    expect(Number.isFinite(ways.away[44]) && Number.isFinite(ways.away[43])).toBe(true);
  });
  test("leaves a tree that is already short alone", () => {
    const short = new Set(line(0, 8));
    expect(shortenTree(links, short, [0, 8])).toEqual(short);
  });
  test("drops twigs that water nothing", () => {
    expect(shortenTree(links, new Set([...line(0, 8), ...line(4, 22)]), [0, 8]).size).toBe(8);
  });
});
