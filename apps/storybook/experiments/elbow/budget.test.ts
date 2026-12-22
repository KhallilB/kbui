import { describe, expect, test } from "bun:test";
import { PARTS, reachedIn, repay, START, STEP } from "./budget";

const total = (shares: Record<string, number>) =>
  Object.values(shares).reduce((sum, share) => sum + share, 0);
const fix = (...ids: string[]) =>
  PARTS.map((part) => (ids.includes(part.id) ? { ...part, give: 0 } : part));

describe("repay", () => {
  test("shares out a raise and leaves fixed parts alone", () => {
    const next = repay(fix("rent"), START, 3000);
    expect(total(next)).toBe(3000);
    expect(next.rent).toBe(START.rent);
    for (const id of ["food", "bills", "travel", "fun", "save"])
      expect(next[id]).toBeGreaterThanOrEqual(START[id]);
  });
  test("takes a pay cut from the parts that can give", () => {
    const next = repay(fix("rent", "bills"), START, 1900);
    expect(total(next)).toBe(1900);
    expect([next.rent, next.bills]).toEqual([START.rent, START.bills]);
    for (const part of PARTS) expect(next[part.id]).toBeGreaterThanOrEqual(part.min);
    expect(START.fun - next.fun).toBeGreaterThan(START.food - next.food);
  });
  test("stops at the least the fixed parts and minimums need", () => {
    const parts = fix("rent");
    const least =
      START.rent + PARTS.reduce((sum, { id, min }) => sum + (id === "rent" ? 0 : min), 0);
    expect(total(repay(parts, START, 200))).toBe(least);
  });
  test("keeps whole steps however the pay moves", () => {
    let shares: Record<string, number> = { ...START };
    for (const pay of [2450, 5000, 1730, 2400, 980, 9000]) {
      shares = repay(PARTS, shares, pay);
      expect(total(shares)).toBe(pay);
      for (const share of Object.values(shares)) expect(share % STEP).toBe(0);
    }
  });
});

describe("reachedIn", () => {
  const december = new Date(2026, 11, 21);
  test("names the month the last payment lands", () => {
    expect(reachedIn(3000, 400, december)).toEqual({ months: 8, month: "August 2027" });
    expect(reachedIn(1200, 1200, december)).toEqual({ months: 1, month: "January 2027" });
  });
  test("is right from the end of a long month", () => {
    expect(reachedIn(800, 400, new Date(2026, 11, 31)).month).toBe("February 2027");
  });
});
