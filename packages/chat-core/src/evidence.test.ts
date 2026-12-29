import { describe, expect, test } from "bun:test";
import { assessEvidence } from "./evidence";
import type { Check } from "./types";

function makeCheck<R extends string | number = string>(
  overrides: Partial<Check<R>> = {},
): Check<R> {
  return {
    id: "chk-1",
    name: "unit-tests",
    source: "ci",
    outcome: "passed",
    coveredRevision: "rev-1" as R,
    checkedAt: "2026-12-29T00:00:00Z",
    ...overrides,
  };
}

describe("assessEvidence", () => {
  test("keeps Outcome independent of Freshness across all outcomes", () => {
    const checks: readonly Check<string>[] = [
      makeCheck({ id: "1", outcome: "failed", coveredRevision: "rev-2" }),
      makeCheck({ id: "2", outcome: "passed", coveredRevision: "rev-1" }),
      makeCheck({ id: "3", outcome: "running", coveredRevision: "rev-2" }),
      makeCheck({ id: "4", outcome: "unknown", coveredRevision: "rev-2" }),
    ];

    const assessed = assessEvidence(checks, "rev-2");

    expect(assessed.map((item) => [item.check.id, item.check.outcome, item.freshness])).toEqual([
      ["1", "failed", "fresh"],
      ["2", "passed", "stale"],
      ["3", "running", "fresh"],
      ["4", "unknown", "fresh"],
    ]);
  });

  test("supports numeric revisions", () => {
    const checks: readonly Check<number>[] = [
      makeCheck<number>({ id: "n1", coveredRevision: 42, outcome: "passed" }),
      makeCheck<number>({ id: "n2", coveredRevision: 41, outcome: "failed" }),
    ];

    const assessed = assessEvidence(checks, 42);

    expect(assessed.map((item) => [item.check.id, item.check.outcome, item.freshness])).toEqual([
      ["n1", "passed", "fresh"],
      ["n2", "failed", "stale"],
    ]);
  });

  test("never treats two null revisions or NaN as equal", () => {
    const nullCheck = makeCheck<string>({ id: "c-null", coveredRevision: null });
    const revCheck = makeCheck<string>({ id: "c-rev", coveredRevision: "rev-1" });
    const nanCheck = makeCheck<number>({ id: "c-nan", coveredRevision: Number.NaN });

    expect(assessEvidence([nullCheck], null)[0]?.freshness).toBe("unknown");
    expect(assessEvidence([nullCheck], "rev-1")[0]?.freshness).toBe("unknown");
    expect(assessEvidence([revCheck], null)[0]?.freshness).toBe("unknown");
    expect(assessEvidence([nanCheck], Number.NaN)[0]?.freshness).toBe("unknown");
    expect(assessEvidence([nanCheck], 1)[0]?.freshness).toBe("unknown");
  });

  test("prevents assistant prose or blank source from certifying fresh or passed checks", () => {
    const sources = [
      "assistant",
      "Assistant-Prose",
      "assistant:prose",
      "assistant/summary",
      "prose",
      "prose-summary",
      "assistant_summary",
      "   ",
    ];
    const inputs = sources.map((source, index) =>
      makeCheck({
        id: `prose-${index}`,
        source,
        outcome: "passed",
        coveredRevision: "rev-1",
      }),
    );

    const assessed = assessEvidence(inputs, "rev-1");

    for (const item of assessed) {
      expect(item.freshness).toBe("unknown");
      expect(item.check.outcome).toBe("unknown");
    }
    expect(inputs[0]?.outcome).toBe("passed");
  });

  test("preserves non-passed outcomes from assistant prose while still refusing fresh certification", () => {
    const check = makeCheck({
      id: "prose-fail",
      source: "assistant",
      outcome: "failed",
      coveredRevision: "rev-1",
    });

    const [assessed] = assessEvidence([check], "rev-1");

    expect(assessed?.freshness).toBe("unknown");
    expect(assessed?.check.outcome).toBe("failed");
  });
});
