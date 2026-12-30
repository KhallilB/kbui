import { describe, expect, test } from "bun:test";
import {
  applyExecutionReceipt,
  applyHistoricalPage,
  assessEvidence,
  type ChatEvent,
  compareReviews,
  createDecisionCommand,
  createEventReducerState,
  createReceiptController,
  createRunController,
  type DecisionCommand,
  type EventReducerOptions,
  type ExecutionReceipt,
  evaluateCommandConcurrency,
  getActionPause,
  getStreamState,
  isActionPaused,
  markReceiptTimedOut,
  type PendingDecision,
  reconcilePendingDecisions,
  reconcileSnapshot,
  reduceEvent,
  reviewActions,
  signalGapTimeout,
  submitDecisionCommand,
  summarizeReturn,
} from "./index";

const STREAM = { scope: "workspace-a", streamId: "thread-1" } as const;

function makeEvent(
  sequence: number,
  eventId: string,
  overrides: Partial<ChatEvent> = {},
): ChatEvent {
  return {
    ...STREAM,
    schemaVersion: 1,
    sequence,
    eventId,
    type: "message.created",
    ...overrides,
  };
}

type ReplayStep =
  | { readonly kind: "live"; readonly event: ChatEvent }
  | { readonly kind: "historical"; readonly events: readonly ChatEvent[] }
  | { readonly kind: "gap-timeout"; readonly detail?: string }
  | {
      readonly kind: "snapshot";
      readonly sequence: number;
      readonly knownReviewIds?: readonly string[];
      readonly seenEventIds?: readonly string[];
    };

function replayStream(steps: readonly ReplayStep[], options: EventReducerOptions = {}) {
  let state = createEventReducerState(options);
  const statuses: string[] = [];

  for (const step of steps) {
    if (step.kind === "live") {
      const res = reduceEvent(state, step.event);
      state = res.state;
      statuses.push(res.status);
    } else if (step.kind === "historical") {
      const res = applyHistoricalPage(state, step.events);
      state = res.state;
      statuses.push(`historical:+${res.addedEvents.length}/dup:${res.duplicateCount}`);
    } else if (step.kind === "gap-timeout") {
      const res = signalGapTimeout(state, { ...STREAM, detail: step.detail });
      state = res.state;
      statuses.push(res.snapshotRefreshRequested ? "gap-timeout:refresh" : "gap-timeout:noop");
    } else {
      const res = reconcileSnapshot(state, {
        ...STREAM,
        sequence: step.sequence,
        knownReviewIds: step.knownReviewIds,
        seenEventIds: step.seenEventIds,
      });
      state = res.state;
      statuses.push(
        `snapshot:${res.applied ? "applied" : "ignored"}:${res.resumed ? "resumed" : "held"}`,
      );
    }
  }

  return { state, stream: getStreamState(state, STREAM.scope, STREAM.streamId), statuses };
}

function makeCommand<R extends string | number = string>(
  overrides: Partial<DecisionCommand<R>> = {},
): DecisionCommand<R> {
  return createDecisionCommand({
    commandId: "cmd-1",
    reviewId: "rev-1",
    proposalVersion: "v1" as R,
    expectedRevision: "r1" as R,
    action: "approve",
    ...overrides,
  });
}

describe("chat-core deterministic replay and concurrency suite", () => {
  test("duplicate events: deduplicates live, buffered, post-snapshot, and replays deterministically", () => {
    const steps: readonly ReplayStep[] = [
      { kind: "live", event: makeEvent(1, "ev-1") },
      { kind: "live", event: makeEvent(1, "ev-1") },
      { kind: "live", event: makeEvent(3, "ev-3") },
      { kind: "live", event: makeEvent(3, "ev-3") },
      { kind: "live", event: makeEvent(2, "ev-2") },
      { kind: "snapshot", sequence: 4, seenEventIds: ["ev-4"] },
      { kind: "live", event: makeEvent(4, "ev-4") },
      { kind: "live", event: makeEvent(5, "ev-5") },
    ];

    const runA = replayStream(steps);
    const runB = replayStream(steps);

    expect(runA).toEqual(runB);
    expect(runA.statuses).toEqual([
      "applied",
      "duplicate",
      "buffered",
      "duplicate",
      "applied",
      "snapshot:applied:held",
      "duplicate",
      "applied",
    ]);
    expect(runA.stream?.liveCursor).toBe(5);
    expect(runA.stream?.appliedEvents.map((e) => e.eventId)).toEqual([
      "ev-1",
      "ev-2",
      "ev-3",
      "ev-5",
    ]);

    // Same eventId in a different stream or scope must not collide.
    const otherStream = reduceEvent(runA.state, {
      ...makeEvent(1, "ev-1"),
      streamId: "thread-2",
    });
    expect(otherStream.status).toBe("applied");
  });

  test("sequence gaps: buffers short gaps, pauses on persistent gap/timeout/conflict, and resumes on fresh snapshot", () => {
    const shortGap = replayStream(
      [
        { kind: "live", event: makeEvent(10, "ev-10") },
        { kind: "live", event: makeEvent(12, "ev-12") },
        { kind: "live", event: makeEvent(13, "ev-13") },
        { kind: "live", event: makeEvent(11, "ev-11") },
      ],
      { maxGapSize: 3 },
    );
    expect(shortGap.statuses).toEqual(["applied", "buffered", "buffered", "applied"]);
    expect(shortGap.stream?.appliedEvents.map((e) => e.sequence)).toEqual([10, 11, 12, 13]);
    expect(shortGap.stream?.bufferedEvents).toEqual([]);

    // Gap timeout pauses actions until snapshot covers the missing sequence and drains tail.
    const timedOut = replayStream(
      [
        { kind: "live", event: makeEvent(1, "ev-1") },
        { kind: "live", event: makeEvent(3, "ev-3") },
        { kind: "gap-timeout", detail: "Missing sequence 2" },
      ],
      { maxGapSize: 3 },
    );
    expect(timedOut.statuses).toEqual(["applied", "buffered", "gap-timeout:refresh"]);
    expect(isActionPaused(timedOut.state, { ...STREAM, action: "approve" })).toBe(true);
    expect(getActionPause(timedOut.state, { ...STREAM, action: "apply" })?.reasons).toContain(
      "gap-timeout",
    );

    const recovered = reconcileSnapshot(timedOut.state, { ...STREAM, sequence: 2 });
    expect(recovered.resumed).toBe(true);
    expect(recovered.stream.liveCursor).toBe(3);
    expect(recovered.stream.appliedEvents.map((e) => e.eventId)).toEqual(["ev-1", "ev-3"]);
    expect(isActionPaused(recovered.state, { ...STREAM, action: "approve" })).toBe(false);

    // Sequence conflict inside buffer triggers stream-wide reconciliation and requires covering snapshot.
    const conflicted = replayStream(
      [
        { kind: "live", event: makeEvent(1, "ev-1") },
        { kind: "live", event: makeEvent(3, "ev-3a") },
        { kind: "live", event: makeEvent(3, "ev-3b") },
        { kind: "snapshot", sequence: 2 },
        { kind: "snapshot", sequence: 3 },
      ],
      { maxGapSize: 3 },
    );
    expect(conflicted.statuses).toEqual([
      "applied",
      "buffered",
      "reconciliation-required",
      "snapshot:applied:held",
      "snapshot:applied:resumed",
    ]);
    expect(conflicted.stream?.reconciliation.status).toBe("idle");
    expect(conflicted.stream?.liveCursor).toBe(3);
  });

  test("page overlap: deduplicates overlapping historical pages and live events without moving liveCursor", () => {
    const result = replayStream([
      { kind: "live", event: makeEvent(5, "ev-5") },
      { kind: "live", event: makeEvent(7, "ev-7") },
      {
        kind: "historical",
        events: [makeEvent(3, "ev-3"), makeEvent(4, "ev-4"), makeEvent(5, "ev-5")],
      },
      {
        kind: "historical",
        events: [
          makeEvent(1, "ev-1"),
          makeEvent(2, "ev-2"),
          makeEvent(3, "ev-3"),
          makeEvent(7, "ev-7"),
        ],
      },
    ]);

    expect(result.statuses).toEqual([
      "applied",
      "buffered",
      "historical:+2/dup:1",
      "historical:+2/dup:2",
    ]);
    expect(result.stream?.liveCursor).toBe(5);
    expect(result.stream?.bufferedEvents.map((e) => e.eventId)).toEqual(["ev-7"]);
    expect(result.stream?.historicalEvents.map((e) => e.sequence)).toEqual([1, 2, 3, 4]);
    expect(result.stream?.reconciliation.status).toBe("idle");
  });

  test("reload during pending approval: preserves pending receipt on match and marks conflict on drift or null revision", () => {
    const preReload = createReceiptController<string>();
    preReload.submit(
      makeCommand({ commandId: "cmd-a", reviewId: "rev-a", expectedRevision: "r10" }),
      { status: "received", updatedAt: "2026-12-30T00:01:00Z" },
    );
    preReload.submit(
      makeCommand({ commandId: "cmd-b", reviewId: "rev-b", expectedRevision: "r10" }),
    );
    preReload.submit(
      makeCommand({ commandId: "cmd-c", reviewId: "rev-c", expectedRevision: "r10" }),
    );

    // Simulate reload: rehydrate a fresh controller from persisted receipts and host pending decisions.
    const persisted = preReload.getSnapshot().receipts;
    const postReload = createReceiptController<string>(persisted);
    const pendingFromHost: readonly PendingDecision<string>[] = [
      {
        reviewId: "rev-a",
        label: "Update retention clause",
        blocking: true,
        revision: "r10",
        viewed: true,
        explicitlyReviewed: true,
        authorized: false,
      },
      {
        reviewId: "rev-b",
        label: "Edit SLA table",
        blocking: true,
        revision: "r11",
        viewed: true,
        explicitlyReviewed: false,
        authorized: false,
      },
      {
        reviewId: "rev-c",
        label: "Clarify appendix",
        blocking: false,
        revision: null,
        viewed: false,
        explicitlyReviewed: false,
        authorized: false,
      },
    ];

    const reconciled = postReload.reconcile(pendingFromHost);
    expect(reconciled.find((r) => r.decision.reviewId === "rev-a")).toMatchObject({
      revisionDrifted: false,
      receipt: { commandId: "cmd-a", status: "received", nextAction: "none" },
    });
    expect(reconciled.find((r) => r.decision.reviewId === "rev-b")).toMatchObject({
      revisionDrifted: true,
      receipt: {
        commandId: "cmd-b",
        status: "conflict",
        actualRevision: "r11",
        nextAction: "recheck",
      },
    });
    expect(reconciled.find((r) => r.decision.reviewId === "rev-c")).toMatchObject({
      revisionDrifted: true,
      receipt: {
        commandId: "cmd-c",
        status: "conflict",
        actualRevision: null,
        nextAction: "recheck",
      },
    });

    // Reloaded snapshot updates the store and keeps return acknowledgment unauthorized.
    expect(postReload.getSnapshot().byCommandId["cmd-b"]?.status).toBe("conflict");
    const summary = summarizeReturn(null, {
      revision: "r11",
      pendingDecisions: pendingFromHost,
      updates: [],
    });
    expect(summary?.blockingCount).toBe(2);
    expect(summary?.acknowledgment).toEqual({
      viewed: false,
      explicitlyReviewed: false,
      authorized: false,
    });
  });

  test("stale and failed evidence: blocks approve across drift, staleness, failure, and prose claims until fresh pass", () => {
    const check = (
      coveredRevision: number | null,
      outcome: "passed" | "failed" | "running" | "unknown",
      source = "ci/unit",
    ) => ({
      id: "chk-1",
      name: "Unit tests",
      source,
      outcome,
      coveredRevision,
      checkedAt: "2026-12-30T00:00:00Z",
    });

    // 1. Fresh passed check on matching revision -> approve is primary.
    const initial = reviewActions(compareReviews(1, 1, [check(1, "passed")]));
    expect(initial.find((a) => a.id === "approve")).toMatchObject({
      primary: true,
      disabled: false,
    });

    // 2. Target drifts to 2 -> drifted blocks approve; compare is primary.
    const drifted = reviewActions(compareReviews(1, 2, [check(1, "passed")]));
    expect(drifted.find((a) => a.id === "approve")).toMatchObject({
      disabled: true,
      disabledReason: "drifted",
    });
    expect(drifted.find((a) => a.primary)?.id).toBe("compare");

    // 3. Proposal rebased to 2, check still covers 1 -> stale evidence blocks approve as unproven; recheck is primary.
    const stale = reviewActions(compareReviews(2, 2, [check(1, "passed")]));
    expect(stale.find((a) => a.id === "approve")).toMatchObject({
      disabled: true,
      disabledReason: "unproven",
    });
    expect(stale.find((a) => a.primary)?.id).toBe("recheck");

    // 4. Fresh check runs on 2 and fails -> failed blocks approve; inspect is primary.
    const failed = reviewActions(compareReviews(2, 2, [check(2, "failed")]));
    expect(failed.find((a) => a.id === "approve")).toMatchObject({
      disabled: true,
      disabledReason: "failed",
    });
    expect(failed.find((a) => a.primary)?.id).toBe("inspect");

    // 5. Assistant prose cannot certify a passing check on 2.
    const proseComp = compareReviews(2, 2, [check(2, "passed", "assistant-summary")]);
    expect(proseComp.checks[0]?.freshness).toBe("unknown");
    expect(proseComp.checks[0]?.check.outcome).toBe("unknown");
    expect(reviewActions(proseComp).find((a) => a.id === "approve")).toMatchObject({
      disabled: true,
      disabledReason: "unproven",
    });

    // 6. Fresh real check passes on 2 -> approve unlocks as primary.
    const recovered = reviewActions(compareReviews(2, 2, [check(2, "passed")]));
    expect(recovered.find((a) => a.id === "approve")).toMatchObject({
      primary: true,
      disabled: false,
    });
  });

  test("competing decisions: newer applied supersedes older pending, late older apply does not supersede newer, and terminal never regresses", () => {
    const cmd1 = makeCommand({ commandId: "cmd-1", reviewId: "rev-1", proposalVersion: "v1" });
    const cmd2 = makeCommand({ commandId: "cmd-2", reviewId: "rev-1", proposalVersion: "v2" });

    let ledger: readonly ExecutionReceipt<string>[] = [];
    ledger = submitDecisionCommand(ledger, cmd1).receipts;
    ledger = submitDecisionCommand(ledger, cmd2).receipts;
    ledger = applyExecutionReceipt(ledger, { commandId: "cmd-2", status: "applied" });

    expect(ledger.find((r) => r.commandId === "cmd-2")?.status).toBe("applied");
    expect(ledger.find((r) => r.commandId === "cmd-1")).toMatchObject({
      status: "superseded",
      nextAction: "recheck",
    });

    // Terminal applied receipt ignores late received/failed/conflict regressions.
    const afterLate = applyExecutionReceipt(
      applyExecutionReceipt(ledger, { commandId: "cmd-2", status: "received" }),
      { commandId: "cmd-2", status: "conflict", actualRevision: "r2" },
    );
    expect(afterLate.find((r) => r.commandId === "cmd-2")?.status).toBe("applied");

    // Reusing commandId with competing intent throws.
    expect(() =>
      submitDecisionCommand(ledger, makeCommand({ commandId: "cmd-2", action: "reject" })),
    ).toThrow();

    // Late apply on older sibling leaves newer command untouched.
    let raceLedger: readonly ExecutionReceipt<string>[] = [];
    raceLedger = submitDecisionCommand(raceLedger, cmd1).receipts;
    raceLedger = submitDecisionCommand(raceLedger, cmd2).receipts;
    raceLedger = applyExecutionReceipt(raceLedger, { commandId: "cmd-1", status: "applied" });
    expect(raceLedger.find((r) => r.commandId === "cmd-1")?.status).toBe("applied");
    expect(raceLedger.find((r) => r.commandId === "cmd-2")?.status).toBe("unconfirmed");
  });

  test("lost acks: holds check-status through timeouts and stale replays, blocks retry until failed, and settles on late apply", () => {
    const cmd = makeCommand({ commandId: "cmd-lost-ack" });

    // Void callback starts unconfirmed + check-status; duplicate submit does not retry.
    const first = submitDecisionCommand([], cmd);
    expect(first.receipt).toMatchObject({
      status: "unconfirmed",
      attempts: 1,
      nextAction: "check-status",
    });
    const dup = submitDecisionCommand(first.receipts, cmd);
    expect(dup.deduplicated).toBe(true);
    expect(dup.receipt.attempts).toBe(1);

    // Host acks received, then times out waiting for terminal execution.
    let ledger = applyExecutionReceipt(first.receipts, {
      commandId: cmd.commandId,
      status: "received",
      updatedAt: "2026-12-30T00:01:00Z",
    });
    expect(ledger[0]?.nextAction).toBe("none");
    ledger = ledger.map((r) => markReceiptTimedOut(r, "Ack timed out"));
    expect(ledger[0]?.nextAction).toBe("check-status");

    // Replayed stale received ack (same or missing timestamp) preserves check-status.
    ledger = applyExecutionReceipt(ledger, {
      commandId: cmd.commandId,
      status: "received",
      updatedAt: "2026-12-30T00:01:00Z",
    });
    expect(ledger[0]?.nextAction).toBe("check-status");

    // Fresh received ack with newer timestamp clears check-status.
    ledger = applyExecutionReceipt(ledger, {
      commandId: cmd.commandId,
      status: "received",
      updatedAt: "2026-12-30T00:02:00Z",
    });
    expect(ledger[0]?.nextAction).toBe("none");

    // Host confirms failure -> retry reuses commandId and increments attempts -> late apply settles.
    ledger = applyExecutionReceipt(ledger, {
      commandId: cmd.commandId,
      status: "failed",
      reason: "Connection dropped",
    });
    const retried = submitDecisionCommand(ledger, cmd);
    expect(retried.deduplicated).toBe(true);
    expect(retried.receipt.attempts).toBe(2);

    const settled = applyExecutionReceipt(retried.receipts, {
      commandId: cmd.commandId,
      status: "applied",
      updatedAt: "2026-12-30T00:03:00Z",
    });
    expect(settled[0]).toMatchObject({
      status: "applied",
      attempts: 2,
      nextAction: "none",
    });
  });

  test("cancel races: preserves Disconnect != Cancel and resolves completion-vs-cancel races deterministically", () => {
    // Race A: disconnect does not cancel; late completion beats pending cancel.
    const runA = createRunController();
    runA.startRun("run-1");
    runA.setConnectionStatus("disconnected");
    expect(runA.getSnapshot()).toMatchObject({
      connectionStatus: "disconnected",
      runStatus: "running",
      cancelStatus: "none",
    });

    runA.setConnectionStatus("connected");
    runA.requestCancel();
    expect(runA.getSnapshot().cancelStatus).toBe("pending");

    runA.completeRun("run-1");
    expect(runA.getSnapshot()).toMatchObject({ runStatus: "completed", cancelStatus: "none" });
    runA.acknowledgeCancel("run-1");
    expect(runA.getSnapshot()).toMatchObject({ runStatus: "completed", cancelStatus: "none" });

    // Race B: cancel ack beats late completion/failure.
    const runB = createRunController();
    runB.startRun("run-2");
    runB.requestCancel();
    runB.acknowledgeCancel("run-2");
    runB.completeRun("run-2");
    runB.failRun("run-2", "late error");
    expect(runB.getSnapshot()).toMatchObject({
      runStatus: "cancelled",
      cancelStatus: "acknowledged",
    });

    // Race C: stale run-2 callbacks cannot disturb a newly started run-3.
    runB.startRun("run-3");
    runB.acknowledgeCancel("run-2");
    runB.completeRun("run-2");
    runB.failRun("run-2", "stale failure");
    expect(runB.getSnapshot()).toMatchObject({
      activeRunId: "run-3",
      runStatus: "running",
      cancelStatus: "none",
    });
  });

  test("null !== null: never treats null or NaN revisions as equal across evidence, drift, actions, concurrency, receipts, and return", () => {
    const nullCheck = {
      id: "chk-null",
      name: "Citation check",
      source: "verifier",
      outcome: "passed" as const,
      coveredRevision: null,
      checkedAt: "2026-12-30T00:00:00Z",
    };

    expect(assessEvidence([nullCheck], null)[0]?.freshness).toBe("unknown");
    expect(
      assessEvidence([{ ...nullCheck, coveredRevision: Number.NaN }], Number.NaN)[0]?.freshness,
    ).toBe("unknown");

    const comparison = compareReviews(null, null, [nullCheck]);
    expect(comparison.drift.status).toBe("unknown");
    expect(comparison.hasUnknownFreshness).toBe(true);

    const actions = reviewActions(comparison);
    expect(actions.find((a) => a.id === "approve")).toMatchObject({
      disabled: true,
      disabledReason: "unknown-revision",
    });
    expect(actions.find((a) => a.primary)?.id).toBe("compare");

    const cmd = makeCommand({ expectedRevision: "r1", proposalVersion: "v1" });
    expect(evaluateCommandConcurrency(cmd, null, "v1")).toEqual({
      status: "conflict",
      actualRevision: null,
      nextAction: "recheck",
    });
    expect(evaluateCommandConcurrency(cmd, "r1", null)).toEqual({
      status: "superseded",
      actualRevision: "r1",
      nextAction: "recheck",
    });

    const receipt = submitDecisionCommand([], cmd).receipts;
    const reconciled = reconcilePendingDecisions(
      [
        {
          reviewId: "rev-1",
          label: "Unknown revision decision",
          blocking: true,
          revision: null,
          viewed: false,
          explicitlyReviewed: false,
          authorized: false,
        },
      ],
      receipt,
    );
    expect(reconciled[0]?.revisionDrifted).toBe(true);
    expect(reconciled[0]?.receipt).toMatchObject({
      status: "conflict",
      actualRevision: null,
      nextAction: "recheck",
    });

    const returnNull = summarizeReturn(
      { revision: null, pendingDecisions: [], updates: [] },
      { revision: null, pendingDecisions: [], updates: [] },
    );
    expect(returnNull).toBeNull();
  });
});
