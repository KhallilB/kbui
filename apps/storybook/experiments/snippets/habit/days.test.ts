import { describe, expect, test } from "bun:test";
import { DAYS, daysOf, tallyOf } from "./days";

describe("habit", () => {
  test("a missed day lowers the count by one, never to zero", () => {
    const clean = tallyOf(daysOf(new Set(), 10, true));
    const gap = tallyOf(daysOf(new Set([4]), 10, true));
    expect(clean.done).toBe(11);
    expect(gap.done).toBe(10);
  });
  test("days missed in a row are one mend", () => {
    expect(tallyOf(daysOf(new Set([4, 5, 8]), 10, true)).mends).toBe(2);
  });
  test("a gap that runs up to today is open until today is ticked", () => {
    const before = tallyOf(daysOf(new Set([9]), 10, false));
    expect([before.open, before.mends]).toEqual([true, 0]);
    const after = tallyOf(daysOf(new Set([9]), 10, true));
    expect([after.open, after.mends]).toEqual([false, 1]);
  });
  test("every day kept fills the bowl", () => {
    expect(tallyOf(daysOf(new Set(), DAYS - 1, true)).share).toBe(1);
  });
});
