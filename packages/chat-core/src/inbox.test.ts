import { describe, expect, test } from "bun:test";
import { groupInbox, type InboxEntry } from "./inbox";

interface TestEntry extends InboxEntry {
  readonly line: string;
}

const entry = (
  id: string,
  reviewId: string,
  needs: boolean,
  at: number,
  blocks: number,
  line = id,
): TestEntry => ({ id, reviewId, needs, at, blocks, line });

describe("groupInbox", () => {
  test("AC-001: orders entries that need someone by highest blocks first, then oldest", () => {
    const entries: readonly TestEntry[] = [
      entry("low-old", "r1", true, 10, 1),
      entry("high-new", "r2", true, 30, 4),
      entry("high-old", "r3", true, 20, 4),
      entry("none-old", "r4", true, 5, 0),
      entry("news-only", "r5", false, 1, 99),
    ];
    const snapshot = [...entries];

    const result = groupInbox(entries);

    expect(result.waiting.map((e) => e.id)).toEqual([
      "high-old",
      "high-new",
      "low-old",
      "none-old",
    ]);
    // Pure: never mutates caller's input array.
    expect(entries).toEqual(snapshot);
  });

  test("AC-002: groups news to one row per review with latest line and count, excluding reviews that need someone", () => {
    const revBPassed = entry("rev-b-u2", "rev-b", false, 40, 0, "Build passed");
    const revCDeployed = entry("rev-c-u1", "rev-c", false, 50, 0, "Preview deployed");
    const entries: readonly TestEntry[] = [
      entry("rev-a-q", "rev-a", true, 10, 2, "Approve migration"),
      entry("rev-a-u1", "rev-a", false, 25, 0, "Checks re-ran"),
      entry("rev-b-u1", "rev-b", false, 15, 0, "Build started"),
      revBPassed,
      entry("rev-b-u3", "rev-b", false, 30, 0, "Lint passed"),
      revCDeployed,
    ];

    const result = groupInbox(entries);

    expect(result.waiting.map((e) => e.id)).toEqual(["rev-a-q"]);
    expect(result.news).toEqual([
      {
        reviewId: "rev-c",
        latest: revCDeployed,
        count: 1,
      },
      {
        reviewId: "rev-b",
        latest: revBPassed,
        count: 3,
      },
    ]);
  });

  test("AC-003: preserves shownOrder for settled rows and appends new arrivals at the end", () => {
    const entries: readonly TestEntry[] = [
      // Previously shown: e1 (still open), e2 (now settled), e3 (still open)
      entry("e1", "r1", true, 20, 1, "First"),
      entry("e2", "r2", false, 10, 3, "Settled in place"),
      entry("e3", "r3", true, 30, 1, "Third"),
      // New arrivals after the inbox opened — even higher priority joins the end
      entry("e4", "r4", true, 5, 10, "Urgent new arrival"),
      entry("e5", "r5", true, 40, 2, "Second new arrival"),
      // Settled review's extra news update must not duplicate the settled row in news
      entry("e2-news", "r2", false, 50, 0, "Applied receipt"),
      // Unrelated news row
      entry("n1", "r6", false, 60, 0, "Unrelated update"),
    ];

    const result = groupInbox(entries, ["e1", "e2", "e3", "gone-id", "e2"]);

    expect(result.waiting.map((e) => e.id)).toEqual(["e1", "e2", "e3", "e4", "e5"]);
    expect(result.news.map((row) => row.reviewId)).toEqual(["r6"]);
  });
});
