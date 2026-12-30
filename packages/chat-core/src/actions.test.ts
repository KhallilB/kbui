import { describe, expect, test } from "bun:test";
import { reviewActions } from "./actions";
import { compareReviews } from "./review";
import type { Check, ReviewComparison } from "./types";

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

describe("reviewActions", () => {
  describe("AC-001: state ordering and precedence", () => {
    test("returns reject and primary approve when current and all checks are fresh and passed", () => {
      const comparison = compareReviews("rev-1", "rev-1", [
        makeCheck({ id: "c1", coveredRevision: "rev-1", outcome: "passed" }),
        makeCheck({ id: "c2", coveredRevision: "rev-1", outcome: "passed" }),
      ]);

      expect(reviewActions(comparison)).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: true, disabled: false, disabledReason: undefined },
      ]);
    });

    test("blocks approve and makes compare primary on drifted reviews", () => {
      const comparison = compareReviews("rev-1", "rev-2", [
        makeCheck({ id: "c1", coveredRevision: "rev-1", outcome: "passed" }),
      ]);

      expect(reviewActions(comparison)).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: false, disabled: true, disabledReason: "drifted" },
        { id: "recheck", primary: false, disabled: false, disabledReason: undefined },
        { id: "compare", primary: true, disabled: false, disabledReason: undefined },
      ]);
    });

    test("blocks approve and makes compare primary when either revision is unknown", () => {
      for (const comparison of [
        compareReviews(null, "rev-1", [makeCheck()]),
        compareReviews("rev-1", null, [makeCheck()]),
        compareReviews(null, null),
        compareReviews(Number.NaN, 1),
      ]) {
        expect(reviewActions(comparison)).toEqual([
          { id: "reject", primary: false, disabled: false, disabledReason: undefined },
          { id: "approve", primary: false, disabled: true, disabledReason: "unknown-revision" },
          { id: "recheck", primary: false, disabled: false, disabledReason: undefined },
          { id: "compare", primary: true, disabled: false, disabledReason: undefined },
        ]);
      }
    });

    test("blocks approve and makes inspect primary when a fresh check failed on the current revision", () => {
      const comparison = compareReviews("rev-1", "rev-1", [
        makeCheck({ id: "c1", coveredRevision: "rev-1", outcome: "passed" }),
        makeCheck({ id: "c2", coveredRevision: "rev-1", outcome: "failed" }),
      ]);

      expect(reviewActions(comparison)).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: false, disabled: true, disabledReason: "failed" },
        { id: "recheck", primary: false, disabled: false, disabledReason: undefined },
        { id: "inspect", primary: true, disabled: false, disabledReason: undefined },
      ]);
    });

    test("disables both approve and primary recheck while a check is running", () => {
      const comparison = compareReviews("rev-1", "rev-1", [
        makeCheck({ id: "c1", coveredRevision: "rev-1", outcome: "passed" }),
        makeCheck({ id: "c2", coveredRevision: "rev-1", outcome: "running" }),
      ]);

      expect(reviewActions(comparison)).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: false, disabled: true, disabledReason: "running" },
        { id: "recheck", primary: true, disabled: true, disabledReason: "running" },
      ]);
    });

    test("blocks approve as unproven for stale, unknown-freshness, unknown-outcome, or prose checks", () => {
      const cases = [
        compareReviews("rev-2", "rev-2", [
          makeCheck({ id: "stale-pass", coveredRevision: "rev-1", outcome: "passed" }),
        ]),
        compareReviews("rev-2", "rev-2", [
          makeCheck({ id: "stale-fail", coveredRevision: "rev-1", outcome: "failed" }),
        ]),
        compareReviews("rev-1", "rev-1", [
          makeCheck({ id: "unknown-rev", coveredRevision: null, outcome: "passed" }),
        ]),
        compareReviews("rev-1", "rev-1", [
          makeCheck({ id: "unknown-out", coveredRevision: "rev-1", outcome: "unknown" }),
        ]),
        compareReviews("rev-1", "rev-1", [
          makeCheck({
            id: "prose",
            source: "assistant",
            coveredRevision: "rev-1",
            outcome: "passed",
          }),
        ]),
      ];

      for (const comparison of cases) {
        expect(reviewActions(comparison)).toEqual([
          { id: "reject", primary: false, disabled: false, disabledReason: undefined },
          { id: "approve", primary: false, disabled: true, disabledReason: "unproven" },
          { id: "recheck", primary: true, disabled: false, disabledReason: undefined },
        ]);
      }
    });

    test("enforces first-match-wins precedence across overlapping states", () => {
      // Drifted beats fresh failed, running, and stale checks; recheck stays enabled for the new revision.
      const driftedAll = compareReviews("rev-1", "rev-2", [
        makeCheck({ id: "f", coveredRevision: "rev-2", outcome: "failed" }),
        makeCheck({ id: "r", coveredRevision: "rev-1", outcome: "running" }),
        makeCheck({ id: "s", coveredRevision: "rev-1", outcome: "passed" }),
      ]);
      expect(reviewActions(driftedAll)).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: false, disabled: true, disabledReason: "drifted" },
        { id: "recheck", primary: false, disabled: false, disabledReason: undefined },
        { id: "compare", primary: true, disabled: false, disabledReason: undefined },
      ]);

      // Unknown revision beats running and stale checks.
      const unknownRunning = compareReviews(null, "rev-1", [
        makeCheck({ id: "f", coveredRevision: "rev-1", outcome: "failed" }),
        makeCheck({ id: "r", coveredRevision: "rev-1", outcome: "running" }),
      ]);
      expect(reviewActions(unknownRunning)).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: false, disabled: true, disabledReason: "unknown-revision" },
        { id: "recheck", primary: false, disabled: false, disabledReason: undefined },
        { id: "compare", primary: true, disabled: false, disabledReason: undefined },
      ]);

      // Fresh failed beats running and stale checks.
      const failedAndRunning = compareReviews("rev-1", "rev-1", [
        makeCheck({ id: "f", coveredRevision: "rev-1", outcome: "failed" }),
        makeCheck({ id: "r", coveredRevision: "rev-1", outcome: "running" }),
        makeCheck({ id: "s", coveredRevision: "rev-0", outcome: "passed" }),
      ]);
      expect(reviewActions(failedAndRunning)).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: false, disabled: true, disabledReason: "failed" },
        { id: "recheck", primary: false, disabled: false, disabledReason: undefined },
        { id: "inspect", primary: true, disabled: false, disabledReason: undefined },
      ]);

      // Running beats stale failed and unproven checks (a stale failure is not failed on this revision).
      const staleFailedAndRunning = compareReviews("rev-2", "rev-2", [
        makeCheck({ id: "sf", coveredRevision: "rev-1", outcome: "failed" }),
        makeCheck({ id: "r", coveredRevision: "rev-2", outcome: "running" }),
      ]);
      expect(reviewActions(staleFailedAndRunning)).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: false, disabled: true, disabledReason: "running" },
        { id: "recheck", primary: true, disabled: true, disabledReason: "running" },
      ]);
    });
  });

  describe("AC-002: drift-only hosts vs empty check results", () => {
    test("keeps current proposals approvable when checks are omitted for drift-only hosts", () => {
      for (const comparison of [
        compareReviews("rev-1", "rev-1"),
        compareReviews("rev-1", "rev-1", undefined),
      ]) {
        expect(reviewActions(comparison)).toEqual([
          { id: "reject", primary: false, disabled: false, disabledReason: undefined },
          { id: "approve", primary: true, disabled: false, disabledReason: undefined },
        ]);
      }

      const driftedOnly = compareReviews("rev-1", "rev-2");
      expect(reviewActions(driftedOnly).find((a) => a.id === "approve")).toEqual({
        id: "approve",
        primary: false,
        disabled: true,
        disabledReason: "drifted",
      });
    });

    test("blocks an explicit empty check list as unproven", () => {
      const comparison = compareReviews("rev-1", "rev-1", []);
      expect(reviewActions(comparison)).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: false, disabled: true, disabledReason: "unproven" },
        { id: "recheck", primary: true, disabled: false, disabledReason: undefined },
      ]);
    });

    test("fails closed when a hand-crafted comparison lacks checksProvided or pairs false with stale checks", () => {
      const missingFlag = {
        ...compareReviews("rev-1", "rev-1"),
        checksProvided: undefined,
      } as unknown as ReviewComparison<string>;
      expect(reviewActions(missingFlag).find((a) => a.id === "approve")).toEqual({
        id: "approve",
        primary: false,
        disabled: true,
        disabledReason: "unproven",
      });

      const staleWithFalseFlag: ReviewComparison<string> = {
        ...compareReviews("rev-2", "rev-2", [
          makeCheck({ coveredRevision: "rev-1", outcome: "passed" }),
        ]),
        checksProvided: false,
      };
      expect(reviewActions(staleWithFalseFlag).find((a) => a.id === "approve")).toEqual({
        id: "approve",
        primary: false,
        disabled: true,
        disabledReason: "unproven",
      });
    });
  });

  describe("AC-003: callback availability and primary fallback", () => {
    test("drops only unavailable buttons and preserves order and existing primary", () => {
      const failed = compareReviews("rev-1", "rev-1", [
        makeCheck({ coveredRevision: "rev-1", outcome: "failed" }),
      ]);

      expect(
        reviewActions(failed, {
          reject: true,
          approve: true,
          recheck: false,
          inspect: true,
        }),
      ).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: false, disabled: true, disabledReason: "failed" },
        { id: "inspect", primary: true, disabled: false, disabledReason: undefined },
      ]);

      // Passing extra available IDs never injects buttons outside the state.
      const ready = compareReviews("rev-1", "rev-1");
      expect(
        reviewActions(ready, {
          reject: true,
          approve: true,
          recheck: true,
          compare: true,
          inspect: true,
        }),
      ).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: true, disabled: false, disabledReason: undefined },
      ]);
    });

    test("promotes the last remaining enabled button when the primary button is dropped", () => {
      const drifted = compareReviews("rev-1", "rev-2", [
        makeCheck({ coveredRevision: "rev-1", outcome: "passed" }),
      ]);
      expect(reviewActions(drifted, { reject: true, approve: true, recheck: true })).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: false, disabled: true, disabledReason: "drifted" },
        { id: "recheck", primary: true, disabled: false, disabledReason: undefined },
      ]);

      const failed = compareReviews("rev-1", "rev-1", [
        makeCheck({ coveredRevision: "rev-1", outcome: "failed" }),
      ]);
      expect(
        reviewActions(failed, { reject: true, approve: true, recheck: true, inspect: undefined }),
      ).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: false, disabled: true, disabledReason: "failed" },
        { id: "recheck", primary: true, disabled: false, disabledReason: undefined },
      ]);
    });

    test("never promotes reject or a disabled button to primary", () => {
      const ready = compareReviews("rev-1", "rev-1");
      expect(reviewActions(ready, { reject: true })).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
      ]);

      const drifted = compareReviews("rev-1", "rev-2");
      expect(reviewActions(drifted, { reject: true, approve: true })).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: false, disabled: true, disabledReason: "drifted" },
      ]);

      const running = compareReviews("rev-1", "rev-1", [
        makeCheck({ coveredRevision: "rev-1", outcome: "running" }),
      ]);
      expect(reviewActions(running, { reject: true, approve: true })).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: false, disabled: true, disabledReason: "running" },
      ]);

      const unproven = compareReviews("rev-1", "rev-1", []);
      expect(reviewActions(unproven, { reject: true, approve: true })).toEqual([
        { id: "reject", primary: false, disabled: false, disabledReason: undefined },
        { id: "approve", primary: false, disabled: true, disabledReason: "unproven" },
      ]);

      expect(reviewActions(ready, {})).toEqual([]);
    });
  });
});
