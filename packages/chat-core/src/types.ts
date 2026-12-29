export type Revision = string | number;
export type Outcome = "passed" | "failed" | "running" | "unknown";
export type Freshness = "fresh" | "stale" | "unknown";
export type DriftStatus = "current" | "drifted" | "unknown";

export interface NavTarget {
  readonly kind: string;
  readonly ref: string;
  readonly label: string;
}

export interface Check<R extends Revision = Revision> {
  readonly id: string;
  readonly name: string;
  readonly source: string;
  readonly scope?: string | undefined;
  readonly outcome: Outcome;
  readonly coveredRevision: R | null;
  readonly checkedAt: string;
  readonly target?: NavTarget | undefined;
}

export interface AssessedCheck<R extends Revision = Revision> {
  readonly check: Check<R>;
  readonly freshness: Freshness;
  readonly currentRevision: R | null;
  readonly reason: string;
}

export interface ReviewDrift<R extends Revision = Revision> {
  readonly status: DriftStatus;
  readonly baseRevision: R | null;
  readonly currentRevision: R | null;
  readonly reason: string;
}

export interface ReviewComparison<R extends Revision = Revision> {
  readonly drift: ReviewDrift<R>;
  readonly checks: readonly AssessedCheck<R>[];
  readonly checksProvided: boolean;
  readonly hasChecks: boolean;
  readonly hasStaleChecks: boolean;
  readonly hasFailedChecks: boolean;
  readonly hasRunningChecks: boolean;
  readonly hasUnknownFreshness: boolean;
}

export interface ReviewSubject<R extends Revision = Revision> {
  readonly id: string;
  readonly kind: string;
  readonly label: string;
  readonly currentRevision: R | null;
  readonly target?: NavTarget | undefined;
}

export interface ReviewProposal<R extends Revision = Revision> {
  readonly id: string;
  readonly summary: string;
  readonly baseRevision: R | null;
  readonly proposalVersion: R;
}

export type ReviewDecisionStatus = "pending" | "approved" | "rejected";

export interface ReviewDecision {
  readonly status: ReviewDecisionStatus;
  readonly blocking: boolean;
  readonly decidedAt?: string | undefined;
  readonly reason?: string | undefined;
}

export interface Review<R extends Revision = Revision> {
  readonly id: string;
  readonly subject: ReviewSubject<R>;
  readonly proposal: ReviewProposal<R>;
  readonly checks: readonly Check<R>[];
  readonly decision: ReviewDecision;
  readonly updatedAt: string;
  readonly viewed?: boolean | undefined;
  readonly explicitlyReviewed?: boolean | undefined;
  readonly authorized?: boolean | undefined;
}

export interface ReturnAcknowledgment {
  readonly viewed: boolean;
  readonly explicitlyReviewed: boolean;
  readonly authorized: boolean;
}

export interface PendingDecision<R extends Revision = Revision> extends ReturnAcknowledgment {
  readonly reviewId: string;
  readonly label: string;
  readonly blocking: boolean;
  readonly revision: R | null;
  readonly target?: NavTarget | undefined;
}

export interface ReturnUpdate {
  readonly id: string;
  readonly reviewId?: string | undefined;
  readonly summary: string;
  readonly material: boolean;
  readonly recordedAt: string;
}

export interface ReturnUpdateBatch {
  readonly reviewId: string | null;
  readonly updates: readonly ReturnUpdate[];
}

export interface ReturnSnapshot<R extends Revision = Revision> {
  readonly revision: R | null;
  readonly pendingDecisions: readonly PendingDecision<R>[];
  readonly updates: readonly ReturnUpdate[];
}

export interface ReturnSummary<R extends Revision = Revision> {
  readonly hasDeltaSinceLastSeen: boolean;
  readonly revisionChanged: boolean;
  readonly pendingDecisions: readonly PendingDecision<R>[];
  readonly blockingCount: number;
  readonly updateBatches: readonly ReturnUpdateBatch[];
  readonly acknowledgment: ReturnAcknowledgment;
}

export function isKnownRevision<R extends Revision>(revision: R | null): revision is R {
  return revision !== null && (typeof revision !== "number" || Number.isFinite(revision));
}
