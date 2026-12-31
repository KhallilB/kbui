import {
  type AssessedCheck,
  type Check,
  compareReviews,
  type ExecutionReceipt,
  type Outcome,
  type ReceiptStatus,
  type ReceiptUpdate,
  type ReviewActionId,
  type Revision,
  reviewActions,
} from "@kb.ui/chat-core";
import { Button } from "@kb.ui/react";
import * as React from "react";
import { CoverageRuler } from "./CoverageRuler";
import { EvidenceMark, EvidenceStrip, summarizeChecks } from "./EvidenceStrip";
import { buildReviewSwap, resolveReviewRuler } from "./reviewCopy";
import { Swap } from "./Swap";
import { useRegroup } from "./useRegroup";

export interface ReviewConflictDetail {
  readonly what: string;
  readonly yours: string;
  readonly now: string;
}
export interface ReviewCardActionState {
  readonly disabled?: boolean | undefined;
  readonly reason?: string | undefined;
}
type DecisionHandler<R extends Revision> =
  | (() => void)
  | (() => ReceiptUpdate<R> | undefined)
  | (() => Promise<ReceiptUpdate<R> | undefined>)
  | (() => Promise<void>);

export interface ReviewCardProps<R extends Revision = Revision>
  extends Omit<React.ComponentPropsWithoutRef<"section">, "title" | "children"> {
  readonly title: string;
  readonly subject?: React.ReactNode | undefined;
  readonly baseRevision: R | null;
  readonly currentRevision: R | null;
  readonly nextRevision?: R | null | undefined;
  readonly appliedRevision?: R | null | undefined;
  readonly revisions?: readonly R[] | undefined;
  readonly checks?: readonly Check<R>[] | undefined;
  readonly receipt?: ReceiptStatus | ExecutionReceipt<R> | null | undefined;
  readonly overdue?: boolean | undefined;
  readonly failureReason?: string | undefined;
  readonly conflict?: ReviewConflictDetail | undefined;
  readonly appName?: string | undefined;
  readonly revisionNoun?: string | undefined;
  readonly actionStates?:
    | Partial<Record<ReviewActionId, ReviewCardActionState | undefined>>
    | undefined;
  readonly onApprove?: DecisionHandler<R> | undefined;
  readonly onReject?: DecisionHandler<R> | undefined;
  readonly onRecheck?: (() => void) | undefined;
  readonly onCompare?: (() => void) | undefined;
  readonly onInspect?: ((check?: AssessedCheck<R>) => void) | undefined;
  readonly onCheckStatus?: (() => void) | undefined;
  readonly children?: React.ReactNode | undefined;
}

const LABELS: Record<ReviewActionId, string> = {
  reject: "Reject",
  approve: "Apply",
  recheck: "Recheck",
  compare: "Compare",
  inspect: "Inspect",
};
const RECEIPT_WORDS: Record<ReceiptStatus, string> = {
  unconfirmed: "Sending your decision",
  received: "Decision received",
  applied: "Applied",
  rejected: "Rejected",
  superseded: "Replaced",
  conflict: "Not applied",
  failed: "Not applied",
};
const isSettled = (r: ReceiptStatus | null) =>
  r === "applied" || r === "rejected" || r === "superseded";

export function ReviewCard<R extends Revision = Revision>({
  title,
  subject,
  baseRevision,
  currentRevision,
  nextRevision,
  appliedRevision,
  revisions,
  checks,
  receipt: receiptProp,
  overdue = false,
  failureReason,
  conflict,
  appName = "the app",
  revisionNoun = "revision",
  actionStates,
  onApprove,
  onReject,
  onRecheck,
  onCompare,
  onInspect,
  onCheckStatus,
  children,
  className,
  ...props
}: ReviewCardProps<R>) {
  const [titleId, reasonId] = [React.useId(), React.useId()];
  const actionsRef = React.useRef<HTMLDivElement>(null);
  const [localReceipt, setLocalReceipt] = React.useState<ReceiptUpdate<R> | null>(null);
  React.useEffect(() => {
    if (receiptProp !== undefined) setLocalReceipt(null);
  }, [receiptProp]);
  const receiptObj = typeof receiptProp === "object" && receiptProp !== null ? receiptProp : null;
  const receipt: ReceiptStatus | null =
    receiptProp !== undefined
      ? (receiptObj?.status ?? (typeof receiptProp === "string" ? receiptProp : null))
      : (localReceipt?.status ?? null);
  const cmp = React.useMemo(
    () => compareReviews(baseRevision, currentRevision, checks),
    [baseRevision, currentRevision, checks],
  );
  const actions = reviewActions(cmp, {
    reject: Boolean(onReject),
    approve: Boolean(onApprove),
    recheck: Boolean(onRecheck),
    compare: Boolean(onCompare),
    inspect: Boolean(onInspect),
  });
  useRegroup(actionsRef, actions.map((a) => a.id).join(","), 2);
  const blocked = reviewActions(cmp, { approve: true }).find(
    (a) => a.id === "approve",
  )?.disabledReason;
  const summary = summarizeChecks(cmp.checks);
  const deciding = isSettled(receipt) || receipt === "unconfirmed" || receipt === "received";
  const ruler = resolveReviewRuler(revisions, cmp, currentRevision);
  const swap = buildReviewSwap({
    cmp,
    blocked,
    receipt,
    overdue,
    noun: revisionNoun,
    app: appName,
    next: nextRevision,
    applied: appliedRevision ?? receiptObj?.actualRevision ?? localReceipt?.actualRevision,
    failureReason: failureReason ?? receiptObj?.reason ?? localReceipt?.reason,
  });
  const { copy } = swap;
  const runDecision = (fn: DecisionHandler<R> | undefined) => {
    if (!fn) return;
    // Approval != Applied: void callbacks stay unconfirmed until host sends an execution receipt.
    setLocalReceipt({ status: "unconfirmed" });
    const apply = (res: unknown) => {
      if (res && typeof res === "object" && "status" in res)
        setLocalReceipt(res as ReceiptUpdate<R>);
    };
    let out: unknown;
    try {
      out = fn();
    } catch (e: unknown) {
      setLocalReceipt({ status: "failed", reason: e instanceof Error ? e.message : undefined });
      return;
    }
    if (out && typeof (out as PromiseLike<unknown>).then === "function")
      void Promise.resolve(out).then(apply, (e: unknown) =>
        setLocalReceipt({ status: "failed", reason: e instanceof Error ? e.message : undefined }),
      );
    else apply(out);
  };
  const failing = cmp.checks.find((c) => c.freshness === "fresh" && c.check.outcome === "failed");
  const handlers: Record<ReviewActionId, () => void> = {
    reject: () => runDecision(onReject),
    approve: () => runDecision(onApprove),
    recheck: () => onRecheck?.(),
    compare: () => onCompare?.(),
    inspect: () => onInspect?.(failing),
  };
  const receiptOutcome: Outcome =
    receipt === "applied"
      ? "passed"
      : receipt === "rejected" || receipt === "superseded"
        ? "failed"
        : "running";
  return (
    <section
      {...props}
      className={className ? `kb-chat-review ${className}` : "kb-chat-review"}
      data-drift={cmp.drift.status}
      data-freshness={summary.freshness}
      data-outcome={summary.outcome}
      data-receipt={receipt ?? undefined}
      data-overdue={overdue ? "true" : undefined}
      aria-labelledby={titleId}
    >
      {ruler && revisions && (
        <CoverageRuler
          revisions={revisions}
          coveredRevision={ruler.coveredRevision}
          currentRevision={currentRevision}
          tone={ruler.tone}
        />
      )}
      <header className="kb-chat-review-head">
        <h3 id={titleId}>{title}</h3>
        {subject !== undefined && <span>{subject}</span>}
      </header>
      <p className="kb-chat-callout">
        <Swap show={swap.firstKey} options={swap.first} />
        <strong>
          <Swap show={swap.secondKey} options={swap.second} />
        </strong>
      </p>
      {receipt === "conflict" && conflict && (
        <div className="kb-chat-delta">
          <strong>{conflict.what}</strong>
          <p>
            <span>
              Yours <span className="kb-chat-id">{conflict.yours}</span>
            </span>{" "}
            <span>
              Now <span className="kb-chat-id">{conflict.now}</span>
            </span>
          </p>
        </div>
      )}
      {children}
      {cmp.hasChecks && (
        <EvidenceStrip
          checks={checks ?? []}
          currentRevision={currentRevision}
          assessed={cmp.checks}
          onInspect={onInspect}
        />
      )}
      <div className="kb-chat-review-foot">
        <p className="kb-chat-reason">
          <Swap
            show={swap.reasonKey}
            options={swap.reason}
            activeId={copy.reason !== null ? reasonId : undefined}
          />
        </p>
        <div className="kb-chat-decide" data-deciding={deciding} data-overdue={overdue}>
          {overdue ? (
            <div className="kb-chat-actions">
              <Button variant="primary" onClick={onCheckStatus}>
                Check status
              </Button>
            </div>
          ) : deciding && receipt ? (
            <p className="kb-chat-receipt" data-receipt={receipt}>
              <EvidenceMark
                outcome={receiptOutcome}
                freshness={isSettled(receipt) ? "fresh" : "unknown"}
              />
              <span>{RECEIPT_WORDS[receipt]}</span>
            </p>
          ) : (
            <div ref={actionsRef} className="kb-chat-actions">
              {actions.map((a) => {
                const ov = actionStates?.[a.id];
                const off = a.disabled || Boolean(ov?.disabled);
                const variant = a.primary
                  ? "primary"
                  : a.id === "reject" || off
                    ? "ghost"
                    : "secondary";
                return (
                  <span key={a.id} data-regroup={a.id} data-action={a.id}>
                    <Button
                      variant={variant}
                      disabled={off}
                      focusableWhenDisabled
                      title={ov?.reason}
                      aria-describedby={
                        a.id === "approve" && copy.reason !== null ? reasonId : undefined
                      }
                      onClick={off ? undefined : handlers[a.id]}
                    >
                      {LABELS[a.id]}
                    </Button>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
