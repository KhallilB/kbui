import { describe, expect, test } from "bun:test";
import { summarizeReturn } from "./return";
import type { PendingDecision, ReturnSnapshot, ReturnUpdate } from "./types";

function makeDecision<R extends string | number = string>(
  overrides: Partial<PendingDecision<R>> = {},
): PendingDecision<R> {
  return {
    reviewId: "rev-a",
    label: "Approve schema edit",
    blocking: false,
    revision: "r1" as R,
    viewed: false,
    explicitlyReviewed: false,
    authorized: false,
    ...overrides,
  };
}

function makeUpdate(overrides: Partial<ReturnUpdate> = {}): ReturnUpdate {
  return {
    id: "upd-1",
    reviewId: "rev-a",
    summary: "Checks finished",
    material: true,
    recordedAt: "2026-12-29T00:00:00Z",
    ...overrides,
  };
}

describe("summarizeReturn", () => {
  test("returns null when nothing material changed", () => {
    const snapshot: ReturnSnapshot<string> = {
      revision: "r1",
      pendingDecisions: [makeDecision({ reviewId: "rev-a", blocking: true })],
      updates: [makeUpdate({ id: "u1", material: true })],
    };

    expect(summarizeReturn(snapshot, snapshot)).toBeNull();

    const withNoiseOnly: ReturnSnapshot<string> = {
      ...snapshot,
      updates: [...snapshot.updates, makeUpdate({ id: "u2", material: false })],
    };
    expect(summarizeReturn(snapshot, withNoiseOnly)).toBeNull();

    const withViewedOnly: ReturnSnapshot<string> = {
      ...snapshot,
      pendingDecisions: [makeDecision({ reviewId: "rev-a", blocking: true, viewed: true })],
    };
    expect(summarizeReturn(snapshot, withViewedOnly)).toBeNull();
  });

  test("when lastSeen is null, shows pending decisions only without claiming changes while away", () => {
    const empty: ReturnSnapshot<string> = {
      revision: "r1",
      pendingDecisions: [],
      updates: [makeUpdate({ id: "u1", material: true })],
    };
    expect(summarizeReturn(null, empty)).toBeNull();

    const withPending: ReturnSnapshot<string> = {
      revision: "r2",
      pendingDecisions: [
        makeDecision({ reviewId: "rev-nonblocking", blocking: false }),
        makeDecision({ reviewId: "rev-blocking", blocking: true }),
      ],
      updates: [makeUpdate({ id: "u1", material: true })],
    };

    const summary = summarizeReturn(null, withPending);
    expect(summary).not.toBeNull();
    expect(summary?.hasDeltaSinceLastSeen).toBe(false);
    expect(summary?.revisionChanged).toBe(false);
    expect(summary?.updateBatches).toEqual([]);
    expect(summary?.pendingDecisions.map((d) => d.reviewId)).toEqual([
      "rev-blocking",
      "rev-nonblocking",
    ]);
    expect(summary?.blockingCount).toBe(1);
  });

  test("orders blocking decisions first and preserves relative order within groups", () => {
    const lastSeen: ReturnSnapshot<string> = {
      revision: "r1",
      pendingDecisions: [],
      updates: [],
    };
    const current: ReturnSnapshot<string> = {
      revision: "r1",
      pendingDecisions: [
        makeDecision({ reviewId: "nb-1", blocking: false }),
        makeDecision({ reviewId: "b-1", blocking: true }),
        makeDecision({ reviewId: "nb-2", blocking: false }),
        makeDecision({ reviewId: "b-2", blocking: true }),
      ],
      updates: [],
    };

    const summary = summarizeReturn(lastSeen, current);
    expect(summary?.pendingDecisions.map((d) => d.reviewId)).toEqual([
      "b-1",
      "b-2",
      "nb-1",
      "nb-2",
    ]);
    expect(summary?.blockingCount).toBe(2);
  });

  test("batches new material informational updates by reviewId", () => {
    const seen = makeUpdate({ id: "u0", reviewId: "rev-a", material: true });
    const lastSeen: ReturnSnapshot<string> = {
      revision: "r1",
      pendingDecisions: [],
      updates: [seen],
    };
    const u1 = makeUpdate({ id: "u1", reviewId: "rev-a", summary: "Lint passed" });
    const u2 = makeUpdate({ id: "u2", reviewId: "rev-b", summary: "Tests failed" });
    const u3 = makeUpdate({ id: "u3", reviewId: "rev-a", summary: "Build passed" });
    const u4 = makeUpdate({ id: "u4", reviewId: undefined, summary: "Workspace reindexed" });
    const ignored = makeUpdate({ id: "u5", reviewId: "rev-a", material: false });

    const current: ReturnSnapshot<string> = {
      revision: "r1",
      pendingDecisions: [],
      updates: [seen, u1, u2, u3, u4, ignored],
    };

    const summary = summarizeReturn(lastSeen, current);
    expect(summary?.hasDeltaSinceLastSeen).toBe(true);
    expect(summary?.updateBatches).toEqual([
      { reviewId: "rev-a", updates: [u1, u3] },
      { reviewId: "rev-b", updates: [u2] },
      { reviewId: null, updates: [u4] },
    ]);
  });

  test("keeps viewed, explicitlyReviewed, and authorized strictly separate", () => {
    const viewedOnly = makeDecision({
      reviewId: "rev-viewed",
      viewed: true,
      explicitlyReviewed: false,
      authorized: false,
    });
    const reviewedOnly = makeDecision({
      reviewId: "rev-reviewed",
      viewed: true,
      explicitlyReviewed: true,
      authorized: false,
    });
    const authorized = makeDecision({
      reviewId: "rev-authorized",
      viewed: true,
      explicitlyReviewed: true,
      authorized: true,
    });

    const summary = summarizeReturn(null, {
      revision: "r1",
      pendingDecisions: [viewedOnly, reviewedOnly, authorized],
      updates: [],
    });

    expect(summary?.pendingDecisions).toEqual([viewedOnly, reviewedOnly]);
    expect(summary?.acknowledgment).toEqual({
      viewed: false,
      explicitlyReviewed: false,
      authorized: false,
    });
  });

  test("detects revision change only when both revisions are non-null and unequal", () => {
    const nullSeen: ReturnSnapshot<string> = {
      revision: null,
      pendingDecisions: [],
      updates: [],
    };
    const revCurrent: ReturnSnapshot<string> = {
      revision: "r2",
      pendingDecisions: [],
      updates: [],
    };
    expect(summarizeReturn(nullSeen, revCurrent)).toBeNull();

    const r1Seen: ReturnSnapshot<string> = {
      revision: "r1",
      pendingDecisions: [],
      updates: [],
    };
    const changed = summarizeReturn(r1Seen, revCurrent);
    expect(changed?.revisionChanged).toBe(true);
    expect(changed?.hasDeltaSinceLastSeen).toBe(true);
  });

  test("treats resolved or removed pending decisions as material changes", () => {
    const blocker = makeDecision({ reviewId: "rev-block", blocking: true });
    const lastSeen: ReturnSnapshot<string> = {
      revision: "r1",
      pendingDecisions: [blocker],
      updates: [],
    };

    const authorizedNow: ReturnSnapshot<string> = {
      revision: "r1",
      pendingDecisions: [{ ...blocker, authorized: true }],
      updates: [],
    };
    const afterAuth = summarizeReturn(lastSeen, authorizedNow);
    expect(afterAuth?.hasDeltaSinceLastSeen).toBe(true);
    expect(afterAuth?.pendingDecisions).toEqual([]);
    expect(afterAuth?.blockingCount).toBe(0);

    const removedNow: ReturnSnapshot<string> = {
      revision: "r1",
      pendingDecisions: [],
      updates: [],
    };
    const afterRemove = summarizeReturn(lastSeen, removedNow);
    expect(afterRemove?.hasDeltaSinceLastSeen).toBe(true);
    expect(afterRemove?.pendingDecisions).toEqual([]);
  });
});
