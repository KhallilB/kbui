import { isKnownRevision, type PendingDecision, type Revision } from "./types";

export type DecisionAction = "approve" | "reject" | "apply" | "recheck" | (string & {});
export type ReceiptStatus =
  | "unconfirmed"
  | "received"
  | "applied"
  | "conflict"
  | "rejected"
  | "failed"
  | "superseded";
export type ReceiptNextAction = "check-status" | "retry" | "recheck" | "none";

export interface DecisionCommand<R extends Revision = Revision> {
  readonly commandId: string;
  readonly reviewId: string;
  readonly proposalVersion: R;
  readonly expectedRevision: R;
  readonly action: DecisionAction;
}
export interface ReceiptUpdate<R extends Revision = Revision> {
  readonly status: ReceiptStatus;
  readonly actualRevision?: R | null | undefined;
  readonly reason?: string | undefined;
  readonly updatedAt?: string | undefined;
}
export interface ExecutionReceipt<R extends Revision = Revision>
  extends DecisionCommand<R>,
    ReceiptUpdate<R> {
  readonly attempts: number;
  readonly nextAction: ReceiptNextAction;
}
export type CommandConcurrencyResult<R extends Revision = Revision> =
  | { readonly status: "current" }
  | {
      readonly status: "conflict" | "superseded";
      readonly actualRevision: R | null;
      readonly nextAction: "recheck";
    };
export interface ReconciledDecision<R extends Revision = Revision> {
  readonly decision: PendingDecision<R>;
  readonly receipt: ExecutionReceipt<R> | null;
  readonly revisionDrifted: boolean;
}
export interface SubmitDecisionResult<R extends Revision = Revision> {
  readonly receipts: readonly ExecutionReceipt<R>[];
  readonly receipt: ExecutionReceipt<R>;
  readonly deduplicated: boolean;
}
export type ExecutionReceiptEvent<R extends Revision = Revision> = ReceiptUpdate<R> & {
  readonly commandId: string;
};

const isTerminal = (s: ReceiptStatus) => s === "applied" || s === "rejected" || s === "superseded";
const nextActionFor = (s: ReceiptStatus): ReceiptNextAction =>
  s === "conflict" || s === "superseded"
    ? "recheck"
    : s === "failed"
      ? "retry"
      : s === "unconfirmed"
        ? "check-status"
        : "none";

function withMeta<R extends Revision>(
  base: ExecutionReceipt<R>,
  u?: ReceiptUpdate<R>,
): ExecutionReceipt<R> {
  if (!u) return base;
  return {
    ...base,
    ...(u.actualRevision !== undefined ? { actualRevision: u.actualRevision } : {}),
    ...(u.reason !== undefined ? { reason: u.reason } : {}),
    ...(u.updatedAt !== undefined ? { updatedAt: u.updatedAt } : {}),
  };
}

function commitReceipt<R extends Revision>(
  list: readonly ExecutionReceipt<R>[],
  index: number,
  updated: ExecutionReceipt<R>,
): readonly ExecutionReceipt<R>[] {
  const next = index === -1 ? [...list, updated] : list.map((r, i) => (i === index ? updated : r));
  if (updated.status !== "applied") return next;
  return next.map((r) =>
    r.commandId === updated.commandId || r.reviewId !== updated.reviewId || isTerminal(r.status)
      ? r
      : { ...r, status: "superseded", nextAction: "recheck" },
  );
}

export function createDecisionCommand<R extends Revision>(
  input: DecisionCommand<R>,
): DecisionCommand<R> {
  const commandId = input.commandId.trim();
  const reviewId = input.reviewId.trim();
  const action = input.action.trim();
  if (!commandId || !reviewId || !action) throw new Error("DecisionCommand IDs must be non-empty");
  if (!isKnownRevision(input.proposalVersion) || !isKnownRevision(input.expectedRevision)) {
    throw new Error("DecisionCommand revisions must be known");
  }
  return {
    commandId,
    reviewId,
    proposalVersion: input.proposalVersion,
    expectedRevision: input.expectedRevision,
    action,
  };
}

export function evaluateCommandConcurrency<R extends Revision>(
  cmd: DecisionCommand<R>,
  currentRevision: R | null,
  currentProposalVersion?: R | null,
): CommandConcurrencyResult<R> {
  if (
    currentProposalVersion !== undefined &&
    (!isKnownRevision(currentProposalVersion) || currentProposalVersion !== cmd.proposalVersion)
  ) {
    return { status: "superseded", actualRevision: currentRevision, nextAction: "recheck" };
  }
  if (!isKnownRevision(currentRevision) || currentRevision !== cmd.expectedRevision) {
    return { status: "conflict", actualRevision: currentRevision, nextAction: "recheck" };
  }
  return { status: "current" };
}

export function settleDecisionCallback<R extends Revision>(
  cmd: DecisionCommand<R>,
  hostResult: ReceiptUpdate<R> | undefined,
): ExecutionReceipt<R> {
  // Void callbacks never synthesize applied; unconfirmed awaits host proof.
  const valid = createDecisionCommand(cmd);
  const status: ReceiptStatus = hostResult?.status ?? "unconfirmed";
  return withMeta({ ...valid, status, attempts: 1, nextAction: nextActionFor(status) }, hostResult);
}

export function markReceiptTimedOut<R extends Revision>(
  receipt: ExecutionReceipt<R>,
  reason?: string,
): ExecutionReceipt<R> {
  if (isTerminal(receipt.status) || receipt.status === "conflict") return receipt;
  const status = receipt.status === "received" ? "received" : "unconfirmed";
  return { ...receipt, status, nextAction: "check-status", ...(reason ? { reason } : {}) };
}

export function submitDecisionCommand<R extends Revision>(
  receipts: readonly ExecutionReceipt<R>[],
  command: DecisionCommand<R>,
  hostResult?: ReceiptUpdate<R>,
): SubmitDecisionResult<R> {
  const valid = createDecisionCommand(command);
  const index = receipts.findIndex((r) => r.commandId === valid.commandId);
  const existing = index !== -1 ? receipts[index] : undefined;
  if (existing) {
    const mismatch =
      existing.reviewId !== valid.reviewId ||
      existing.proposalVersion !== valid.proposalVersion ||
      existing.expectedRevision !== valid.expectedRevision ||
      existing.action !== valid.action;
    if (mismatch) throw new Error(`commandId "${valid.commandId}" cannot be reused for new intent`);
    // Only failed receipts can retry; unconfirmed/timed-out commands require check-status first.
    if (existing.status !== "failed") return { receipts, receipt: existing, deduplicated: true };
    const retried = {
      ...settleDecisionCallback(valid, hostResult),
      attempts: existing.attempts + 1,
    };
    return {
      receipts: commitReceipt(receipts, index, retried),
      receipt: retried,
      deduplicated: true,
    };
  }
  const created = settleDecisionCallback(valid, hostResult);
  return { receipts: commitReceipt(receipts, -1, created), receipt: created, deduplicated: false };
}

export function applyExecutionReceipt<R extends Revision>(
  receipts: readonly ExecutionReceipt<R>[],
  event: ExecutionReceiptEvent<R>,
): readonly ExecutionReceipt<R>[] {
  const index = receipts.findIndex((r) => r.commandId === event.commandId);
  const existing = index !== -1 ? receipts[index] : undefined;
  if (!existing || isTerminal(existing.status)) return receipts;
  if (existing.status === "received" && event.status === "unconfirmed") return receipts;
  const updated = withMeta(
    { ...existing, status: event.status, nextAction: nextActionFor(event.status) },
    event,
  );
  return commitReceipt(receipts, index, updated);
}

export function reconcilePendingDecisions<R extends Revision>(
  pendingDecisions: readonly PendingDecision<R>[],
  receipts: readonly ExecutionReceipt<R>[],
): readonly ReconciledDecision<R>[] {
  const latest = new Map(receipts.map((r) => [r.reviewId, r]));
  return pendingDecisions.map((decision) => {
    const receipt = latest.get(decision.reviewId) ?? null;
    if (
      !receipt ||
      decision.authorized ||
      isTerminal(receipt.status) ||
      (isKnownRevision(decision.revision) && decision.revision === receipt.expectedRevision)
    ) {
      return { decision, receipt, revisionDrifted: false };
    }
    return {
      decision,
      receipt: {
        ...receipt,
        status: "conflict",
        actualRevision: decision.revision,
        nextAction: "recheck",
      },
      revisionDrifted: true,
    };
  });
}
