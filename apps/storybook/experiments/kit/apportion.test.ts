import { describe, expect, test } from "bun:test";
import { apportion, type Part, settle } from "./apportion";

const parts: Part[] = [
  { id: "sleep", min: 3, give: 1 },
  { id: "work", min: 0.5, give: 0.4 },
  { id: "eat", min: 0.5, give: 1 },
  { id: "nothing", min: 0.25, give: 3 },
];
const day = { sleep: 8, work: 10, eat: 2, nothing: 4 };
const total = (shares: Record<string, number>) =>
  Object.values(shares).reduce((sum, share) => sum + share, 0);

describe("apportion", () => {
  test("keeps the total when a part grows or shrinks", () => {
    for (const work of [0.5, 4, 9.5, 12, 15]) {
      expect(total(apportion(parts, day, "work", work))).toBeCloseTo(24, 9);
    }
  });
  test("takes most from the softest part", () => {
    const next = apportion(parts, day, "work", 12);
    expect(day.nothing - next.nothing).toBeGreaterThan(day.eat - next.eat);
  });
  test("stops when nobody has anything left to give", () => {
    const next = apportion(parts, day, "work", 24);
    for (const part of parts.filter(({ id }) => id !== "work"))
      expect(next[part.id]).toBeCloseTo(part.min, 9);
    expect(next.work).toBeCloseTo(20.25, 9);
  });
  test("never takes from a held part", () => {
    const held = parts.map((part) => (part.id === "sleep" ? { ...part, give: 0 } : part));
    expect(apportion(held, day, "work", 24).sleep).toBe(8);
  });
  test("leaves a held part alone when it is the one being set", () => {
    const held = parts.map((part) => (part.id === "sleep" ? { ...part, give: 0 } : part));
    for (const wanted of [3, 7, 12]) expect(apportion(held, day, "sleep", wanted)).toEqual(day);
  });
});

describe("settle", () => {
  test("rounds to the step without losing time", () => {
    const next = settle({ sleep: 7.9, work: 10.37, eat: 1.93, nothing: 3.8 }, 0.25, "work");
    expect(total(next)).toBe(24);
    expect(next.work).toBe(10.25);
    for (const share of Object.values(next)) expect(share % 0.25).toBe(0);
  });
});
