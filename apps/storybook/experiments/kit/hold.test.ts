import { describe, expect, test } from "bun:test";
import { advanceHold } from "./hold";

describe("advanceHold", () => {
  test("fills in exactly the given time", () => {
    let share = 0;
    for (let i = 0; i < 10; i++) share = advanceHold(share, true, 0.1, 1);
    expect(share).toBeCloseTo(1);
  });
  test("drains when let go, and never goes below empty", () => {
    expect(advanceHold(0.5, false, 0.1, 1)).toBeCloseTo(0.3);
    expect(advanceHold(0.1, false, 1, 1)).toBe(0);
  });
  test("a finished hold does not drain", () => {
    expect(advanceHold(1, false, 5, 1)).toBe(1);
  });
});
