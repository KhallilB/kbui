import { describe, expect, test } from "bun:test";
import { GRID, type Ink, scatter } from "./cloud";

const { across, up } = GRID;
function shape(inside: (x: number, y: number) => boolean): Ink {
  return Float32Array.from({ length: across * up }, (_, i) =>
    inside(i % across, Math.floor(i / across)) ? 1 : 0,
  );
}
const ring = shape((x, y) => Math.abs(Math.hypot(x - 9.5, y - 7.5) - 6) < 2);
const stripes = shape((x) => x % 5 < 2);

describe("scatter", () => {
  test("casts exactly the two shapes it was given", () => {
    const cloud = scatter(ring, stripes, 7);
    for (let y = 0; y < up; y++) {
      // A layer with nothing on one side cannot cast anything on the other.
      const both = [ring, stripes].every((ink) =>
        ink.slice(y * across, (y + 1) * across).some(Boolean),
      );
      for (let i = 0; i < across; i++) {
        let front = false;
        let side = false;
        for (let j = 0; j < across; j++) {
          front ||= cloud[(j * up + y) * across + i] === 255;
          side ||= cloud[(i * up + y) * across + j] === 255;
        }
        expect(front).toBe(both && ring[y * across + i] > 0);
        expect(side).toBe(both && stripes[y * across + i] > 0);
      }
    }
  });
  test("hangs every fragment that has air above it", () => {
    const cloud = scatter(ring, stripes, 7);
    for (let i = 0; i < across * across; i++) {
      const at = (y: number) => cloud[(Math.floor(i / across) * up + y) * across + (i % across)];
      for (let y = 1; y < up; y++) if (at(y - 1)) expect(at(y)).toBeGreaterThan(0);
    }
  });
  test("is mostly air", () => {
    const filled = scatter(ring, stripes, 7).filter((cell) => cell === 255).length;
    expect(filled / (across * up * across)).toBeLessThan(0.06);
  });
});
