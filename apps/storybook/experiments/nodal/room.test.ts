import { describe, expect, test } from "bun:test";
import {
  betterSpot,
  curveAt,
  edgeOf,
  fieldOf,
  HEARD,
  planOf,
  type Room,
  SIZE,
  sample,
  spreadOf,
} from "./room";

const room: Room = { width: 3.4, depth: 4.6 };
const at = (hertz: number) => hertz - HEARD.min;

describe("curveAt", () => {
  test("a speaker and a chair can swap places without changing the sound", () => {
    const one = curveAt(room, [0.2, 0.15], [0.6, 0.7]);
    const two = curveAt(room, [0.6, 0.7], [0.2, 0.15]);
    for (const hertz of [30, 62, 118, 190]) expect(one[at(hertz)]).toBeCloseTo(two[at(hertz)], 0);
  });
  test("halfway down the room, the first note that fits the room's length disappears", () => {
    const note = Math.round(343 / 2 / room.depth);
    const wall = curveAt(room, [0.5, 0.05], [0.5, 0.95]);
    const middle = curveAt(room, [0.5, 0.05], [0.5, 0.5]);
    expect(wall[at(note)] - middle[at(note)]).toBeGreaterThan(8);
  });
  test("averages to zero, so every reading is against the rest of the bass", () => {
    const curve = curveAt(room, [0.2, 0.15], [0.6, 0.7]);
    expect(curve.reduce((sum, level) => sum + level, 0) / curve.length).toBeCloseTo(0, 3);
  });
});

test("the salt map agrees with the curve about which seat is louder", () => {
  const plan = planOf(room);
  const read = (x: number, y: number, field: Float32Array) =>
    sample(field, plan.x + x * plan.width, plan.y + y * plan.height);
  const field = fieldOf(room, [0.5, 0.06], 37);
  expect(field.length).toBe(SIZE * SIZE);
  expect(read(0.5, 0.5, field)).toBeLessThan(read(0.5, 0.95, field) / 2);
});

describe("betterSpot", () => {
  const rooms: Room[] = [room, { width: 5.4, depth: 6.8 }, { width: 2.6, depth: 3 }];
  test("never makes it worse, keeps off the walls and in front of the chair", () => {
    for (const each of rooms) {
      const chair = [0.5, 0.62] as const;
      const now = [0.5, 0.08] as const;
      const spot = betterSpot(each, now, chair);
      if (!spot) continue;
      expect(spreadOf(curveAt(each, spot, chair))).toBeLessThan(
        spreadOf(curveAt(each, now, chair)),
      );
      expect(Math.min(spot[0], 1 - spot[0]) * each.width).toBeGreaterThan(0.29);
      expect(Math.min(spot[1], 1 - spot[1]) * each.depth).toBeGreaterThan(0.29);
      const gap = Math.hypot((spot[0] - chair[0]) * each.width, (spot[1] - chair[1]) * each.depth);
      expect(gap).toBeGreaterThan(0.79);
      expect(spot[1]).toBeLessThan(chair[1]);
    }
  });
  test("has nothing to add once it has been followed", () => {
    const chair = [0.4, 0.7] as const;
    const spot = betterSpot(room, [0.5, 0.07], chair);
    expect(spot).not.toBeNull();
    if (spot) expect(betterSpot(room, spot, chair)).toBeNull();
  });
});

test("the edge is negative inside the room and positive outside", () => {
  const edge = edgeOf(room, 32);
  expect(edge[16 * 32 + 16]).toBeLessThan(0);
  expect(edge[0]).toBeGreaterThan(0);
});
