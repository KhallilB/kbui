import { describe, expect, test } from "bun:test";
import { coveragePositions, resolveCoveredRevision } from "./coverage";
import { assessEvidence } from "./evidence";
import type { Check } from "./types";

describe("coveragePositions", () => {
  test("computes (i + 0.6) / (n - 0.1) positions for covered, current, and all revisions", () => {
    const pos = coveragePositions(["r1", "r2", "r3"], "r1", "r3");
    expect(pos).not.toBeNull();
    expect(pos?.coveredIndex).toBe(0);
    expect(pos?.currentIndex).toBe(2);
    expect(pos?.covered).toBeCloseTo(0.6 / 2.9, 10);
    expect(pos?.current).toBeCloseTo(2.6 / 2.9, 10);
    expect(pos?.points.map((p) => p.revision)).toEqual(["r1", "r2", "r3"]);
    expect(pos?.points[1]?.position).toBeCloseTo(1.6 / 2.9, 10);

    const single = coveragePositions(["r1"], "r1", "r1");
    expect(single?.covered).toBeCloseTo(0.6 / 0.9, 10);
    expect(single?.current).toBeCloseTo(0.6 / 0.9, 10);
  });

  test("draws no bar (covered=0) when covered revision is null or NaN", () => {
    const nullCovered = coveragePositions(["r1", "r2", "r3"], null, "r3");
    expect(nullCovered).not.toBeNull();
    expect(nullCovered?.covered).toBe(0);
    expect(nullCovered?.coveredIndex).toBeNull();
    expect(nullCovered?.coveredRevision).toBeNull();
    expect(nullCovered?.current).toBeCloseTo(2.6 / 2.9, 10);

    const nanCovered = coveragePositions([1, 2, 3], Number.NaN, 3);
    expect(nanCovered?.covered).toBe(0);
    expect(nanCovered?.coveredIndex).toBeNull();
  });

  test("returns null (no ruler) when revisions is empty or current/covered is missing from revisions", () => {
    expect(coveragePositions([], "r1", "r1")).toBeNull();
    expect(coveragePositions(["r1", "r2"], "r1", null)).toBeNull();
    expect(coveragePositions([1, 2], 1, Number.NaN)).toBeNull();
    expect(coveragePositions(["r1", "r2"], "r1", "r9")).toBeNull();
    expect(coveragePositions(["r1", "r2"], "r0", "r2")).toBeNull();
  });
});

describe("resolveCoveredRevision", () => {
  const makeCheck = (
    id: string,
    outcome: Check<string>["outcome"],
    coveredRevision: string | null,
    source: Check<string>["source"] = "ci",
  ): Check<string> => ({
    id,
    name: id,
    source,
    outcome,
    coveredRevision,
    checkedAt: "2026-01-01T00:00:00Z",
  });

  test("picks the oldest revision covered by any finished check and ignores running checks", () => {
    const revisions = ["r1", "r2", "r3", "r4"] as const;
    const assessed = assessEvidence(
      [
        makeCheck("build", "passed", "r3"),
        makeCheck("tests", "passed", "r2"),
        makeCheck("lint", "running", "r4"),
      ],
      "r4",
    );
    expect(resolveCoveredRevision(revisions, assessed)).toBe("r2");
  });

  test("keeps previousCovered when all checks are running and returns null without one", () => {
    const revisions = ["r1", "r2", "r3"] as const;
    const assessed = assessEvidence([makeCheck("build", "running", "r3")], "r3");
    expect(resolveCoveredRevision(revisions, assessed, "r2")).toBe("r2");
    expect(resolveCoveredRevision(revisions, assessed)).toBeNull();
  });

  test("preserves previousCovered during partial reruns so running checks never advance coverage", () => {
    const revisions = ["r1", "r2", "r3"] as const;
    const assessed = assessEvidence(
      [makeCheck("build", "running", "r3"), makeCheck("tests", "passed", "r2")],
      "r3",
    );
    expect(resolveCoveredRevision(revisions, assessed, "r1")).toBe("r1");
    expect(resolveCoveredRevision(revisions, assessed, "r3")).toBe("r2");
    expect(resolveCoveredRevision(revisions, assessed, "r0")).toBeUndefined();
  });

  test("returns null (no bar) for empty checks or unknown freshness/revision, and undefined when missing from revisions", () => {
    const revisions = ["r1", "r2", "r3"] as const;
    expect(resolveCoveredRevision(revisions, [])).toBeNull();

    const prose = assessEvidence([makeCheck("build", "passed", "r2", "assistant")], "r2");
    expect(resolveCoveredRevision(revisions, prose)).toBeNull();

    const missing = assessEvidence([makeCheck("build", "passed", "r0")], "r2");
    expect(resolveCoveredRevision(revisions, missing)).toBeUndefined();
  });
});
