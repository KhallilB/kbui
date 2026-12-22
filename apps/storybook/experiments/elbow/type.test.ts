import { describe, expect, test } from "bun:test";
import { fitWord } from "./type";

const widths = [1, 1.5, 2, 2.5, 3, 3.5];
const drawn = (box: number, height: number) => {
  const { size, width, stretch, spacing } = fitWord(widths, 4, box, height);
  const cuts = [25, 50, 75, 100, 125, 151];
  const at = Math.max(
    1,
    cuts.findIndex((cut) => cut >= width),
  );
  const natural =
    widths[at - 1] +
    ((width - cuts[at - 1]) / (cuts[at] - cuts[at - 1])) * (widths[at] - widths[at - 1]);
  return (natural * size + spacing * 3) * stretch;
};

describe("fitWord", () => {
  test("fills the box at every shape, from a sliver to a banner", () => {
    for (const [box, height] of [
      [60, 300],
      [300, 100],
      [500, 120],
      [1400, 40],
    ])
      expect(drawn(box, height)).toBeCloseTo(box, 3);
  });
  test("spreads letters only after the font runs out of width", () => {
    expect(fitWord(widths, 4, 300, 100).spacing).toBe(0);
    expect(fitWord(widths, 4, 1400, 40).spacing).toBeGreaterThan(0);
  });
});
