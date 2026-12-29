import { describe, expect, test } from "bun:test";
import { compareReviews } from "./review";
import type { Check } from "./types";

function makeCheck<R extends string | number = string>(
  overrides: Partial<Check<R>> = {},
): Check<R> {
  return {
    id: "chk-1",
    name: "typecheck",
    source: "ci",
    outcome: "passed",
    coveredRevision: "rev-1" as R,
    checkedAt: "2026-12-29T00:00:00Z",
    ...overrides,
  };
}

describe("compareReviews", () => {
  test("works in drift-only mode with zero checks", () => {
    const current = compareReviews("rev-1", "rev-1");
    expect(current.drift.status).toBe("current");
    expect(current.checks).toEqual([]);
    expect(current.hasChecks).toBe(false);
    expect(current.hasStaleChecks).toBe(false);
    expect(current.hasFailedChecks).toBe(false);
    expect(current.hasRunningChecks).toBe(false);
    expect(current.hasUnknownFreshness).toBe(false);

    const drifted = compareReviews("rev-1", "rev-2", []);
    expect(drifted.drift.status).toBe("drifted");
    expect(drifted.hasChecks).toBe(false);
  });

  test("reports unknown drift when either or both revisions are null", () => {
    expect(compareReviews(null, null).drift.status).toBe("unknown");
    expect(compareReviews(null, "rev-1").drift.status).toBe("unknown");
    expect(compareReviews("rev-1", null).drift.status).toBe("unknown");
    expect(compareReviews(Number.NaN, 1).drift.status).toBe("unknown");
  });

  test("separates target drift from check freshness", () => {
    const driftedWithFreshCheck = compareReviews("rev-1", "rev-2", [
      makeCheck({ id: "c1", coveredRevision: "rev-2", outcome: "passed" }),
    ]);
    expect(driftedWithFreshCheck.drift.status).toBe("drifted");
    expect(driftedWithFreshCheck.checks[0]?.freshness).toBe("fresh");
    expect(driftedWithFreshCheck.hasChecks).toBe(true);
    expect(driftedWithFreshCheck.hasStaleChecks).toBe(false);

    const currentWithStaleCheck = compareReviews("rev-2", "rev-2", [
      makeCheck({ id: "c2", coveredRevision: "rev-1", outcome: "passed" }),
    ]);
    expect(currentWithStaleCheck.drift.status).toBe("current");
    expect(currentWithStaleCheck.checks[0]?.freshness).toBe("stale");
    expect(currentWithStaleCheck.hasStaleChecks).toBe(true);
  });

  test("summarizes failed, running, stale, and unknown-freshness checks independently of drift", () => {
    const result = compareReviews(10, 10, [
      makeCheck<number>({ id: "1", coveredRevision: 10, outcome: "failed" }),
      makeCheck<number>({ id: "2", coveredRevision: 10, outcome: "running" }),
      makeCheck<number>({ id: "3", coveredRevision: 9, outcome: "passed" }),
      makeCheck<number>({ id: "4", coveredRevision: null, outcome: "passed" }),
    ]);

    expect(result.drift.status).toBe("current");
    expect(result.hasChecks).toBe(true);
    expect(result.hasFailedChecks).toBe(true);
    expect(result.hasRunningChecks).toBe(true);
    expect(result.hasStaleChecks).toBe(true);
    expect(result.hasUnknownFreshness).toBe(true);
  });
});
