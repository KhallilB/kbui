import { describe, expect, test } from "bun:test";
import { clockOf, rings, SENSORS, yesterday } from "./sensors";

const day = (values: number[]) => values.map((value, minute) => ({ minute, value }));

describe("rings", () => {
  test("rings once for one long stay above the limit", () => {
    expect(rings(day([0, 5, 5, 5, 5, 0]), 3, 2)).toEqual([3]);
  });
  test("a wait longer than the crossing keeps it quiet", () => {
    expect(rings(day([0, 5, 5, 0]), 3, 2)).toEqual([]);
  });
  test("rings again only after coming back down", () => {
    expect(rings(day([5, 5, 0, 5, 5]), 3, 0)).toEqual([0, 3]);
  });
  test("exactly on the limit is not above it", () => {
    expect(rings(day([3, 3, 3]), 3, 0)).toEqual([]);
  });
});

describe("sample days", () => {
  for (const [name, sensor] of Object.entries(SENSORS)) {
    const readings = yesterday(sensor);
    test(`${name}: no wait rings for harmless crossings, the suggested wait for the real one`, () => {
      expect(rings(readings, sensor.limit, 0).length).toBeGreaterThan(1);
      expect(rings(readings, sensor.limit, sensor.wait)).toHaveLength(1);
    });
    test(`${name}: stays on its own dial`, () => {
      for (const { value } of readings) {
        expect(value).toBeGreaterThan(sensor.min);
        expect(value).toBeLessThan(sensor.max);
      }
    });
  }
  test("clock", () => expect(clockOf(1445 - 1440 + 540)).toBe("09:05"));
});
