import { describe, expect, test } from "bun:test";
import {
  applyExecutionReceipt,
  createDecisionCommand,
  type DecisionCommand,
  type ExecutionReceipt,
  evaluateCommandConcurrency,
  markReceiptTimedOut,
  reconcilePendingDecisions,
  settleDecisionCallback,
  submitDecisionCommand,
} from "./receipts";
import type { PendingDecision } from "./types";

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

describe("receipts", () => {
  test("enforces optimistic concurrency fields on DecisionCommand", () => {
    expect(() =>
      createDecisionCommand({
        commandId: "   ",
        reviewId: "rev-1",
        proposalVersion: "v1",
        expectedRevision: "r1",
        action: "approve",
      }),
    ).toThrow();

    expect(() =>
      createDecisionCommand<number>({
        commandId: "cmd-nan",
        reviewId: "rev-1",
        proposalVersion: 1,
        expectedRevision: Number.NaN,
        action: "apply",
      }),
    ).toThrow();

    const cmd = makeCommand({ proposalVersion: "v2", expectedRevision: "r5" });
    expect(evaluateCommandConcurrency(cmd, "r5", "v2")).toEqual({ status: "current" });
    expect(evaluateCommandConcurrency(cmd, "r6", "v2")).toEqual({
      status: "conflict",
      actualRevision: "r6",
      nextAction: "recheck",
    });
    expect(evaluateCommandConcurrency(cmd, null, "v2")).toEqual({
      status: "conflict",
      actualRevision: null,
      nextAction: "recheck",
    });
    expect(evaluateCommandConcurrency(cmd, "r5", "v3")).toEqual({
      status: "superseded",
      actualRevision: "r5",
      nextAction: "recheck",
    });
  });

  test("keeps Approval distinct from Applied and prompts Check status on timeout", () => {
    const cmd = makeCommand({ action: "approve" });

    const fromVoid = settleDecisionCallback(cmd, undefined);
    expect(fromVoid.status).toBe("unconfirmed");
    expect(fromVoid.nextAction).toBe("check-status");

    const fromReceived = settleDecisionCallback(cmd, {
      status: "received",
      updatedAt: "2026-12-29T00:01:00Z",
    });
    expect(fromReceived.status).toBe("received");
    expect(fromReceived.nextAction).toBe("none");

    const fromApplied = settleDecisionCallback(cmd, {
      status: "applied",
      updatedAt: "2026-12-29T00:02:00Z",
    });
    expect(fromApplied.status).toBe("applied");

    const timedOut = markReceiptTimedOut(fromVoid, "Host did not respond within 15s");
    expect(timedOut.status).toBe("unconfirmed");
    expect(timedOut.nextAction).toBe("check-status");
    expect(timedOut.reason).toBe("Host did not respond within 15s");

    const fromFailed = settleDecisionCallback(cmd, { status: "failed", reason: "Host rejected" });
    const afterLateTimeout = markReceiptTimedOut(fromFailed, "Late timeout");
    expect(afterLateTimeout).toBe(fromFailed);
    expect(afterLateTimeout.status).toBe("failed");
    expect(afterLateTimeout.nextAction).toBe("retry");
  });

  test("deduplicates idempotent commandId retries, blocks retry until failed, and rejects mismatched intent", () => {
    const cmd = makeCommand({ commandId: "cmd-retry" });

    const first = submitDecisionCommand([], cmd);
    expect(first.deduplicated).toBe(false);
    expect(first.receipt.status).toBe("unconfirmed");
    expect(first.receipt.attempts).toBe(1);
    expect(first.receipts).toHaveLength(1);

    // Duplicate submit while unconfirmed/timed-out must not retry until host answers.
    const dupUnconfirmed = submitDecisionCommand(first.receipts, cmd);
    expect(dupUnconfirmed.deduplicated).toBe(true);
    expect(dupUnconfirmed.receipt.attempts).toBe(1);
    expect(dupUnconfirmed.receipt.nextAction).toBe("check-status");
    expect(dupUnconfirmed.receipts).toHaveLength(1);

    const timedOut = [markReceiptTimedOut(first.receipt, "Host timed out")];
    const dupTimedOut = submitDecisionCommand(timedOut, cmd);
    expect(dupTimedOut.deduplicated).toBe(true);
    expect(dupTimedOut.receipt.attempts).toBe(1);
    expect(dupTimedOut.receipt.nextAction).toBe("check-status");

    // Once host confirms failure, retry reuses commandId and increments attempts.
    const failed = applyExecutionReceipt(timedOut, {
      commandId: "cmd-retry",
      status: "failed",
      reason: "Transient host error",
    });
    const retry = submitDecisionCommand(failed, cmd);
    expect(retry.deduplicated).toBe(true);
    expect(retry.receipt.commandId).toBe("cmd-retry");
    expect(retry.receipt.attempts).toBe(2);
    expect(retry.receipts).toHaveLength(1);

    const applied = applyExecutionReceipt(retry.receipts, {
      commandId: "cmd-retry",
      status: "applied",
      updatedAt: "2026-12-29T00:03:00Z",
    });
    const retryAfterApplied = submitDecisionCommand(applied, cmd);
    expect(retryAfterApplied.deduplicated).toBe(true);
    expect(retryAfterApplied.receipt.status).toBe("applied");
    expect(retryAfterApplied.receipt.attempts).toBe(2);

    expect(() =>
      submitDecisionCommand(applied, makeCommand({ commandId: "cmd-retry", action: "reject" })),
    ).toThrow();
  });

  test("prevents terminal regression and supersedes sibling pending commands on apply", () => {
    const cmd1 = makeCommand({ commandId: "cmd-1", reviewId: "rev-9", proposalVersion: "v1" });
    const cmd2 = makeCommand({ commandId: "cmd-2", reviewId: "rev-9", proposalVersion: "v2" });

    let ledger: readonly ExecutionReceipt<string>[] = [];
    ledger = submitDecisionCommand(ledger, cmd1).receipts;
    ledger = submitDecisionCommand(ledger, cmd2).receipts;

    ledger = applyExecutionReceipt(ledger, { commandId: "cmd-2", status: "applied" });
    expect(ledger.find((r) => r.commandId === "cmd-2")?.status).toBe("applied");
    expect(ledger.find((r) => r.commandId === "cmd-1")?.status).toBe("superseded");

    const afterLateReceived = applyExecutionReceipt(ledger, {
      commandId: "cmd-2",
      status: "received",
    });
    expect(afterLateReceived.find((r) => r.commandId === "cmd-2")?.status).toBe("applied");

    // Delayed unconfirmed/received events must not undo a confirmed failed or conflict receipt.
    let failedLedger = submitDecisionCommand(
      [],
      makeCommand({ commandId: "cmd-fail", reviewId: "rev-12" }),
    ).receipts;
    failedLedger = applyExecutionReceipt(failedLedger, {
      commandId: "cmd-fail",
      status: "failed",
      reason: "Host error",
    });
    const afterLateAck = applyExecutionReceipt(failedLedger, {
      commandId: "cmd-fail",
      status: "received",
    });
    expect(afterLateAck.find((r) => r.commandId === "cmd-fail")?.status).toBe("failed");
    expect(afterLateAck.find((r) => r.commandId === "cmd-fail")?.nextAction).toBe("retry");

    // Replayed received ack after timeout must preserve check-status when updatedAt is absent/unchanged.
    let timedOutLedger = submitDecisionCommand(
      [],
      makeCommand({ commandId: "cmd-ack", reviewId: "rev-13" }),
      { status: "received", updatedAt: "2026-12-29T00:01:00Z" },
    ).receipts;
    timedOutLedger = timedOutLedger.map((r) => markReceiptTimedOut(r, "Timed out"));
    const afterSameReplay = applyExecutionReceipt(timedOutLedger, {
      commandId: "cmd-ack",
      status: "received",
      updatedAt: "2026-12-29T00:01:00Z",
    });
    expect(afterSameReplay[0]?.nextAction).toBe("check-status");
    const afterNoTsReplay = applyExecutionReceipt(timedOutLedger, {
      commandId: "cmd-ack",
      status: "received",
    });
    expect(afterNoTsReplay[0]?.nextAction).toBe("check-status");

    // Late apply of an older command must not supersede a newer command for the same reviewId.
    let ordered: readonly ExecutionReceipt<string>[] = [];
    ordered = submitDecisionCommand(
      ordered,
      makeCommand({ commandId: "cmd-v1", reviewId: "rev-11", proposalVersion: "v1" }),
    ).receipts;
    ordered = submitDecisionCommand(
      ordered,
      makeCommand({ commandId: "cmd-v2", reviewId: "rev-11", proposalVersion: "v2" }),
    ).receipts;
    ordered = applyExecutionReceipt(ordered, { commandId: "cmd-v1", status: "applied" });
    expect(ordered.find((r) => r.commandId === "cmd-v1")?.status).toBe("applied");
    expect(ordered.find((r) => r.commandId === "cmd-v2")?.status).toBe("unconfirmed");
    ordered = applyExecutionReceipt(ordered, { commandId: "cmd-v2", status: "applied" });
    expect(ordered.find((r) => r.commandId === "cmd-v2")?.status).toBe("applied");
  });

  test("reconciles pending decisions across reloads by stable reviewId", () => {
    const cmdCurrent = makeCommand({
      commandId: "cmd-old-1",
      reviewId: "rev-keep",
      expectedRevision: "r1",
    });
    const cmdDrifted = makeCommand({
      commandId: "cmd-old-2",
      reviewId: "rev-drift",
      expectedRevision: "r1",
    });

    let ledger: readonly ExecutionReceipt<string>[] = [];
    ledger = submitDecisionCommand(ledger, cmdCurrent).receipts;
    ledger = applyExecutionReceipt(ledger, { commandId: "cmd-old-1", status: "received" });
    ledger = submitDecisionCommand(ledger, cmdDrifted).receipts;

    const reloaded: readonly PendingDecision<string>[] = [
      {
        reviewId: "rev-keep",
        label: "Update config",
        blocking: true,
        revision: "r1",
        viewed: true,
        explicitlyReviewed: true,
        authorized: false,
      },
      {
        reviewId: "rev-drift",
        label: "Patch schema",
        blocking: true,
        revision: "r2",
        viewed: true,
        explicitlyReviewed: false,
        authorized: false,
      },
    ];

    const reconciled = reconcilePendingDecisions(reloaded, ledger);
    expect(reconciled).toHaveLength(2);

    const kept = reconciled.find((item) => item.decision.reviewId === "rev-keep");
    expect(kept?.receipt?.commandId).toBe("cmd-old-1");
    expect(kept?.receipt?.status).toBe("received");
    expect(kept?.revisionDrifted).toBe(false);

    const drifted = reconciled.find((item) => item.decision.reviewId === "rev-drift");
    expect(drifted?.receipt?.commandId).toBe("cmd-old-2");
    expect(drifted?.receipt?.status).toBe("conflict");
    expect(drifted?.receipt?.actualRevision).toBe("r2");
    expect(drifted?.receipt?.nextAction).toBe("recheck");
    expect(drifted?.revisionDrifted).toBe(true);
  });
});
