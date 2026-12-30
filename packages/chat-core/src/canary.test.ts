import { describe, expect, test } from "bun:test";
import {
  type ChatEvent,
  type Check,
  compareReviews,
  createDecisionCommand,
  createDraftController,
  createEventReducerState,
  createReceiptController,
  createRunController,
  evaluateCommandConcurrency,
  isActionPaused,
  type NavTarget,
  type PendingDecision,
  type ReturnSnapshot,
  reconcileSnapshot,
  reduceEvent,
  reviewActions,
  summarizeReturn,
} from "./index";

interface DocumentReviewState {
  readonly reviewId: string;
  readonly label: string;
  readonly proposalVersion: string;
  readonly baseRevision: string;
  readonly checks: readonly Check<string>[];
  readonly blocking: boolean;
}

/** Headless plain-TS document-reviewer session built exclusively on @kb.ui/chat-core. */
function createDocumentReviewerCanary(initialRevision: string, initialSection: NavTarget) {
  let documentRevision = initialRevision;
  const stream = { scope: "doc-review", streamId: "doc-policy-2026" } as const;
  let reducerState = createEventReducerState({ maxGapSize: 2 });
  const draft = createDraftController({ selection: initialSection });
  const receipts = createReceiptController<string>();
  const run = createRunController();

  return {
    draft,
    receipts,
    run,
    applyExternalEdit(nextRevision: string) {
      documentRevision = nextRevision;
    },
    ingestEvent(event: Omit<ChatEvent, "scope" | "streamId" | "schemaVersion">) {
      const res = reduceEvent(reducerState, { ...stream, schemaVersion: 1, ...event });
      reducerState = res.state;
      return res;
    },
    recoverSnapshot(sequence: number, knownReviewIds: readonly string[]) {
      const res = reconcileSnapshot(reducerState, { ...stream, sequence, knownReviewIds });
      reducerState = res.state;
      return res;
    },
    isApplyPaused: () => isActionPaused(reducerState, { ...stream, action: "apply" }),
    evaluateReview(review: DocumentReviewState) {
      const comparison = compareReviews(review.baseRevision, documentRevision, review.checks);
      const actions = reviewActions(comparison, {
        reject: true,
        approve: true,
        recheck: true,
        compare: true,
        inspect: true,
      });
      return { comparison, actions };
    },
    submitApply(review: DocumentReviewState, commandId: string) {
      const cmd = createDecisionCommand({
        commandId,
        reviewId: review.reviewId,
        proposalVersion: review.proposalVersion,
        expectedRevision: review.baseRevision,
        action: "apply",
      });
      const submitted = receipts.submit(cmd);
      return { command: cmd, receipt: submitted };
    },
    hostSettleApply(
      cmd: ReturnType<typeof createDecisionCommand<string>>,
      latestProposalVersion: string,
    ) {
      const check = evaluateCommandConcurrency(cmd, documentRevision, latestProposalVersion);
      if (check.status === "current") {
        receipts.acknowledge(cmd.commandId, {
          status: "applied",
          actualRevision: documentRevision,
          updatedAt: "2026-12-30T01:00:00Z",
        });
      } else {
        receipts.acknowledge(cmd.commandId, {
          status: check.status,
          actualRevision: check.actualRevision,
          reason: `Document is at ${String(check.actualRevision)}, expected ${cmd.expectedRevision}`,
          updatedAt: "2026-12-30T01:00:00Z",
        });
      }
      return check;
    },
    summarizeReturn(
      lastSeen: ReturnSnapshot<string> | null,
      pendingDecisions: readonly PendingDecision<string>[],
      updates: ReturnSnapshot<string>["updates"],
    ) {
      return summarizeReturn(lastSeen, {
        revision: documentRevision,
        pendingDecisions,
        updates,
      });
    },
  };
}

describe("headless plain-TS document-reviewer canary", () => {
  const section42: NavTarget = {
    kind: "document-section",
    ref: "sec-4.2",
    label: "§4.2 Retention",
  };
  const section43: NavTarget = {
    kind: "document-section",
    ref: "sec-4.3",
    label: "§4.3 Redaction",
  };

  test("exercises edit drift, citation staleness, return summary, and stale-apply conflict end to end", () => {
    const reviewer = createDocumentReviewerCanary("doc-r10", section42);
    reviewer.run.startRun("review-run-1");

    // Draft freezes selected section on send and prompts Keep/Switch on mid-draft section jump.
    reviewer.draft.setText("Verify the 90-day retention exception against Annex B.");
    reviewer.draft.setHostSelection(section43);
    expect(reviewer.draft.getSnapshot().selectionPrompt).toEqual({
      current: section42,
      incoming: section43,
    });
    reviewer.draft.keepSelection();
    reviewer.draft.beginSend();
    expect(reviewer.draft.getSnapshot().frozenSelection).toEqual(section42);
    reviewer.draft.completeSend();
    expect(reviewer.draft.getSnapshot().text).toBe("");

    // 1. Edit drift: proposal starts current with fresh passing citation check, then drifts.
    const reviewV1: DocumentReviewState = {
      reviewId: "rev-retention",
      label: "Clarify 90-day retention exception",
      proposalVersion: "prop-1",
      baseRevision: "doc-r10",
      blocking: true,
      checks: [
        {
          id: "cit-1",
          name: "Citation verification",
          source: "citation-verifier",
          outcome: "passed",
          coveredRevision: "doc-r10",
          checkedAt: "2026-12-30T00:10:00Z",
          target: section42,
        },
      ],
    };

    const beforeEdit = reviewer.evaluateReview(reviewV1);
    expect(beforeEdit.comparison.drift.status).toBe("current");
    expect(beforeEdit.actions.find((a) => a.id === "approve")).toMatchObject({
      primary: true,
      disabled: false,
    });

    // External collaborator edits the document to doc-r11.
    reviewer.applyExternalEdit("doc-r11");
    const afterEdit = reviewer.evaluateReview(reviewV1);
    expect(afterEdit.comparison.drift).toMatchObject({
      status: "drifted",
      baseRevision: "doc-r10",
      currentRevision: "doc-r11",
    });
    expect(afterEdit.actions.find((a) => a.id === "approve")).toMatchObject({
      disabled: true,
      disabledReason: "drifted",
    });
    expect(afterEdit.actions.find((a) => a.primary)?.id).toBe("compare");

    // 2. Citation staleness: proposal rebased to doc-r11, but citation check still covers doc-r10.
    const reviewV2StaleCitations: DocumentReviewState = {
      ...reviewV1,
      proposalVersion: "prop-2",
      baseRevision: "doc-r11",
    };
    const staleEval = reviewer.evaluateReview(reviewV2StaleCitations);
    expect(staleEval.comparison.drift.status).toBe("current");
    expect(staleEval.comparison.hasStaleChecks).toBe(true);
    expect(staleEval.comparison.checks[0]?.freshness).toBe("stale");
    expect(staleEval.actions.find((a) => a.id === "approve")).toMatchObject({
      disabled: true,
      disabledReason: "unproven",
    });
    expect(staleEval.actions.find((a) => a.primary)?.id).toBe("recheck");

    // Assistant prose cannot substitute for a real citation verifier.
    const proseAttempt = reviewer.evaluateReview({
      ...reviewV2StaleCitations,
      checks: [
        {
          id: "cit-prose",
          name: "Assistant summary",
          source: "assistant",
          outcome: "passed",
          coveredRevision: "doc-r11",
          checkedAt: "2026-12-30T00:12:00Z",
        },
      ],
    });
    expect(proseAttempt.comparison.checks[0]?.freshness).toBe("unknown");
    expect(proseAttempt.actions.find((a) => a.id === "approve")?.disabled).toBe(true);

    // Fresh citation check on doc-r11 unlocks approve.
    const reviewV2Fresh: DocumentReviewState = {
      ...reviewV2StaleCitations,
      checks: [
        {
          id: "cit-2",
          name: "Citation verification",
          source: "citation-verifier",
          outcome: "passed",
          coveredRevision: "doc-r11",
          checkedAt: "2026-12-30T00:15:00Z",
          target: section42,
        },
      ],
    };
    const freshEval = reviewer.evaluateReview(reviewV2Fresh);
    expect(freshEval.comparison.hasStaleChecks).toBe(false);
    expect(freshEval.actions.find((a) => a.id === "approve")).toMatchObject({
      primary: true,
      disabled: false,
    });

    // 3. Return summary: reviewer stepped away at doc-r10 and returns at doc-r11.
    const lastSeen: ReturnSnapshot<string> = {
      revision: "doc-r10",
      pendingDecisions: [
        {
          reviewId: reviewV1.reviewId,
          label: reviewV1.label,
          blocking: true,
          revision: "doc-r10",
          viewed: true,
          explicitlyReviewed: false,
          authorized: false,
        },
      ],
      updates: [],
    };
    const currentPending: readonly PendingDecision<string>[] = [
      {
        reviewId: "rev-glossary",
        label: "Add acronym to glossary",
        blocking: false,
        revision: "doc-r11",
        viewed: false,
        explicitlyReviewed: false,
        authorized: false,
      },
      {
        reviewId: reviewV2Fresh.reviewId,
        label: reviewV2Fresh.label,
        blocking: true,
        revision: "doc-r11",
        viewed: true,
        explicitlyReviewed: true,
        authorized: false,
      },
    ];
    const summary = reviewer.summarizeReturn(lastSeen, currentPending, [
      {
        id: "upd-heartbeat",
        reviewId: reviewV2Fresh.reviewId,
        summary: "Background poll",
        material: false,
        recordedAt: "2026-12-30T00:14:00Z",
      },
      {
        id: "upd-citation",
        reviewId: reviewV2Fresh.reviewId,
        summary: "Citation verifier passed on doc-r11",
        material: true,
        recordedAt: "2026-12-30T00:15:00Z",
      },
    ]);

    expect(summary).not.toBeNull();
    expect(summary?.hasDeltaSinceLastSeen).toBe(true);
    expect(summary?.revisionChanged).toBe(true);
    expect(summary?.blockingCount).toBe(1);
    expect(summary?.pendingDecisions.map((d) => d.reviewId)).toEqual([
      "rev-retention",
      "rev-glossary",
    ]);
    expect(summary?.updateBatches).toEqual([
      {
        reviewId: "rev-retention",
        updates: [
          {
            id: "upd-citation",
            reviewId: "rev-retention",
            summary: "Citation verifier passed on doc-r11",
            material: true,
            recordedAt: "2026-12-30T00:15:00Z",
          },
        ],
      },
    ]);
    expect(summary?.acknowledgment).toEqual({
      viewed: false,
      explicitlyReviewed: false,
      authorized: false,
    });

    // 4. Stale-apply conflict: submit apply for doc-r11 while another edit lands doc-r12.
    const { command, receipt } = reviewer.submitApply(reviewV2Fresh, "cmd-apply-retention");
    expect(receipt.status).toBe("unconfirmed");
    expect(receipt.nextAction).toBe("check-status");

    reviewer.applyExternalEdit("doc-r12");
    const concurrency = reviewer.hostSettleApply(command, "prop-2");
    expect(concurrency).toEqual({
      status: "conflict",
      actualRevision: "doc-r12",
      nextAction: "recheck",
    });
    expect(reviewer.receipts.getSnapshot().byCommandId["cmd-apply-retention"]).toMatchObject({
      status: "conflict",
      actualRevision: "doc-r12",
      nextAction: "recheck",
    });

    // Event stream gap pauses apply until a snapshot restores continuity.
    reviewer.ingestEvent({
      sequence: 1,
      eventId: "ev-1",
      type: "review.opened",
      reviewId: "rev-retention",
    });
    const gap = reviewer.ingestEvent({ sequence: 6, eventId: "ev-6", type: "message.created" });
    expect(gap.status).toBe("reconciliation-required");
    expect(reviewer.isApplyPaused()).toBe(true);

    const recovered = reviewer.recoverSnapshot(6, ["rev-retention"]);
    expect(recovered.resumed).toBe(true);
    expect(reviewer.isApplyPaused()).toBe(false);

    reviewer.run.completeRun("review-run-1");
    expect(reviewer.run.getSnapshot().runStatus).toBe("completed");
  });
});
