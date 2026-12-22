import { describe, expect, test } from "bun:test";
import {
  castOn,
  chartFor,
  fitName,
  leftOut,
  longName,
  ROUNDS,
  stepOf,
  writtenOut,
} from "./pattern";

describe("cast on", () => {
  test("is a tenth smaller than the head and closes the repeats", () => {
    expect(castOn(56, 22)).toBe(108);
    expect(castOn(40, 22)).toBe(84);
    for (const gauge of [14, 18, 22, 26, 32])
      for (const head of [40, 50, 56]) expect(castOn(head, gauge) % 12).toBe(0);
  });
});

describe("names", () => {
  test("keep letters with accents and drop what cannot be knitted", () => {
    expect(fitName("Zoë!", 108)).toBe("ZOE");
    expect(fitName("Мария", 108)).toBe("");
  });
  test("spell letters the chart has no shape for the usual way", () => {
    expect(fitName("Søren", 108)).toBe("SOREN");
    expect(fitName("Łukasz", 108)).toBe("LUKASZ");
  });
  test("say which signs were left out", () => {
    expect(leftOut("Zoë!")).toBe("!");
    expect(leftOut("Мария")).toBe("МАРИЯ");
    expect(leftOut("Søren")).toBe("");
  });
  test("are cut at the last letter that fits the hat", () => {
    expect(longName("Maximilian", 60)).toBe(true);
    expect(fitName("Maximilian", 60).length).toBeLessThan(10);
    expect(longName("Molly", 108)).toBe(false);
  });
});

describe("chart", () => {
  const chart = chartFor("MOLLY", 108);
  test("covers every stitch of every round", () => {
    expect(chart).toHaveLength(ROUNDS);
    for (const row of chart) expect(row).toHaveLength(108);
  });
  test("hearts close across the seam", () => {
    const hearts = chartFor("", 96);
    for (const row of hearts) {
      expect(Object.keys(row)).toHaveLength(96);
      expect(row.filter((yarn) => yarn === 2).length % 8).toBe(0);
    }
  });
  test("never needs more than two yarns in a round", () => {
    for (const row of chart) expect(new Set(row).size).toBeLessThanOrEqual(2);
  });
});

describe("a round in words", () => {
  const chart = chartFor("MOLLY", 108);
  test("adds up to the whole round", () => {
    for (let round = 0; round < ROUNDS; round++) {
      const { runs, repeat } = stepOf(chart, round);
      const once = runs.reduce((sum, run) => sum + run.count, 0);
      if (runs.length) expect(once * repeat).toBe(108);
    }
  });
  test("folds a repeat and reads from the right", () => {
    const row = [0, 0, 0, 1, 1, 2, 0, 0, 0, 1, 1, 2];
    expect(stepOf([[], [], [], row], 3)).toMatchObject({
      repeat: 2,
      runs: [
        { yarn: 2, count: 1 },
        { yarn: 1, count: 2 },
        { yarn: 0, count: 3 },
      ],
    });
  });
  test("warns when the idle yarn would hang loose", () => {
    expect(stepOf([[], [], [], [0, 0, 0, 0, 0, 0, 1]], 3).carry).toBe(true);
    expect(stepOf([[], [], [], [0, 0, 0, 1]], 3).carry).toBe(false);
  });
  test("the copied pattern has one line for each round", () => {
    const text = writtenOut("MOLLY", 108, "cream");
    expect(text.match(/^Round \d+:/gm)).toHaveLength(ROUNDS);
    expect(text).toContain("Cast on 108");
  });
});
