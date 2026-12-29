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

const INTENT_KEYS = ["reviewId", "proposalVersion", "expectedRevision", "action"] as const;
const isTerminal = (s: ReceiptStatus) => s === "applied" || s === "rejected" || s === "superseded";
const isPending = (s: ReceiptStatus) => s === "unconfirmed" || s === "received";
function nextAction(s: ReceiptStatus): ReceiptNextAction {
  if (s === "conflict" || s === "superseded") return "recheck";
  return s === "failed" ? "retry" : s === "unconfirmed" ? "check-status" : "none";
}

function merge<R extends Revision>(base: ExecutionReceipt<R>, u?: ReceiptUpdate<R>) {
  if (!u) return base;
  const out: Record<string, unknown> = { ...base };
  for (const k of ["actualRevision", "reason", "updatedAt"] as const)
    if (u[k] !== undefined) out[k] = u[k];
  return out as unknown as ExecutionReceipt<R>;
}

function commit<R extends Revision>(
  list: readonly ExecutionReceipt<R>[],
  idx: number,
  rec: ExecutionReceipt<R>,
): readonly ExecutionReceipt<R>[] {
  const next = idx === -1 ? [...list, rec] : list.map((r, i) => (i === idx ? rec : r));
  const appliedIdx = idx === -1 ? next.length - 1 : idx;
  return rec.status !== "applied"
    ? next
    : next.map((r, i) =>
        i >= appliedIdx || r.reviewId !== rec.reviewId || isTerminal(r.status)
          ? r
          : { ...r, status: "superseded", nextAction: "recheck" },
      );
}

export function createDecisionCommand<R extends Revision>(
  c: DecisionCommand<R>,
): DecisionCommand<R> {
  const [commandId, reviewId, action] = [c.commandId.trim(), c.reviewId.trim(), c.action.trim()];
  if (!commandId || !reviewId || !action) throw new Error("DecisionCommand IDs must be non-empty");
  if (!isKnownRevision(c.proposalVersion) || !isKnownRevision(c.expectedRevision))
    throw new Error("DecisionCommand revisions must be known");
  return { ...c, commandId, reviewId, action };
}

export function evaluateCommandConcurrency<R extends Revision>(
  cmd: DecisionCommand<R>,
  rev: R | null,
  ver?: R | null,
): CommandConcurrencyResult<R> {
  if (ver !== undefined && (!isKnownRevision(ver) || ver !== cmd.proposalVersion))
    return { status: "superseded", actualRevision: rev, nextAction: "recheck" };
  if (!isKnownRevision(rev) || rev !== cmd.expectedRevision)
    return { status: "conflict", actualRevision: rev, nextAction: "recheck" };
  return { status: "current" };
}

export function settleDecisionCallback<R extends Revision>(
  cmd: DecisionCommand<R>,
  res: ReceiptUpdate<R> | undefined,
): ExecutionReceipt<R> {
  // Void callbacks never synthesize applied; unconfirmed awaits host proof.
  const status: ReceiptStatus = res?.status ?? "unconfirmed";
  const base = {
    ...createDecisionCommand(cmd),
    status,
    attempts: 1,
    nextAction: nextAction(status),
  };
  return merge(base, res);
}

export function markReceiptTimedOut<R extends Revision>(
  rec: ExecutionReceipt<R>,
  reason?: string,
): ExecutionReceipt<R> {
  if (!isPending(rec.status)) return rec;
  return { ...rec, nextAction: "check-status", ...(reason ? { reason } : {}) };
}

export function submitDecisionCommand<R extends Revision>(
  list: readonly ExecutionReceipt<R>[],
  cmd: DecisionCommand<R>,
  res?: ReceiptUpdate<R>,
): SubmitDecisionResult<R> {
  const valid = createDecisionCommand(cmd);
  const idx = list.findIndex((r) => r.commandId === valid.commandId);
  const cur = idx !== -1 ? list[idx] : undefined;
  if (cur) {
    if (INTENT_KEYS.some((k) => cur[k] !== valid[k]))
      throw new Error(`commandId "${valid.commandId}" cannot be reused for new intent`);
    // Only failed receipts can retry; unconfirmed/timed-out commands require check-status first.
    if (cur.status !== "failed") return { receipts: list, receipt: cur, deduplicated: true };
    const retried = { ...settleDecisionCallback(valid, res), attempts: cur.attempts + 1 };
    return { receipts: commit(list, idx, retried), receipt: retried, deduplicated: true };
  }
  const created = settleDecisionCallback(valid, res);
  return { receipts: commit(list, -1, created), receipt: created, deduplicated: false };
}

export function applyExecutionReceipt<R extends Revision>(
  list: readonly ExecutionReceipt<R>[],
  ev: ExecutionReceiptEvent<R>,
): readonly ExecutionReceipt<R>[] {
  const idx = list.findIndex((r) => r.commandId === ev.commandId);
  const cur = idx !== -1 ? list[idx] : undefined;
  if (!cur || isTerminal(cur.status) || (!isPending(cur.status) && isPending(ev.status)))
    return list;
  const sameTs = ev.updatedAt === undefined || ev.updatedAt === cur.updatedAt;
  const staleAck = ev.status === "received" && cur.nextAction === "check-status" && sameTs;
  if (cur.status === "received" && (ev.status === "unconfirmed" || staleAck)) return list;
  const next = merge({ ...cur, status: ev.status, nextAction: nextAction(ev.status) }, ev);
  return commit(list, idx, next);
}

export function reconcilePendingDecisions<R extends Revision>(
  pending: readonly PendingDecision<R>[],
  list: readonly ExecutionReceipt<R>[],
): readonly ReconciledDecision<R>[] {
  const latest = new Map(list.map((r) => [r.reviewId, r]));
  return pending.map((decision) => {
    const rec = latest.get(decision.reviewId) ?? null;
    const same =
      rec && isKnownRevision(decision.revision) && decision.revision === rec.expectedRevision;
    if (!rec || decision.authorized || isTerminal(rec.status) || same)
      return { decision, receipt: rec, revisionDrifted: false };
    const receipt: ExecutionReceipt<R> = {
      ...rec,
      status: "conflict",
      actualRevision: decision.revision,
      nextAction: "recheck",
    };
    return { decision, receipt, revisionDrifted: true };
  });
}
