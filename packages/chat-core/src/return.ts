import {
  isKnownRevision,
  type PendingDecision,
  type ReturnAcknowledgment,
  type ReturnSnapshot,
  type ReturnSummary,
  type ReturnUpdate,
  type ReturnUpdateBatch,
  type Revision,
} from "./types";

const INITIAL_ACKNOWLEDGMENT: ReturnAcknowledgment = {
  viewed: false,
  explicitlyReviewed: false,
  authorized: false,
};

function partitionPendingDecisions<R extends Revision>(
  decisions: readonly PendingDecision<R>[],
): { readonly pendingDecisions: readonly PendingDecision<R>[]; readonly blockingCount: number } {
  const blocking: PendingDecision<R>[] = [];
  const nonBlocking: PendingDecision<R>[] = [];
  for (const decision of decisions) {
    if (decision.authorized) continue;
    if (decision.blocking) blocking.push(decision);
    else nonBlocking.push(decision);
  }
  return {
    pendingDecisions: [...blocking, ...nonBlocking],
    blockingCount: blocking.length,
  };
}

function sameDecisionRevision<R extends Revision>(a: R | null, b: R | null): boolean {
  if (!isKnownRevision(a) && !isKnownRevision(b)) return true;
  return a === b;
}

function hasPendingDecisionChange<R extends Revision>(
  previous: readonly PendingDecision<R>[],
  currentUnresolved: readonly PendingDecision<R>[],
): boolean {
  const previousUnresolvedById = new Map<string, PendingDecision<R>>();
  for (const decision of previous) {
    if (!decision.authorized) previousUnresolvedById.set(decision.reviewId, decision);
  }
  if (previousUnresolvedById.size !== currentUnresolved.length) return true;

  for (const decision of currentUnresolved) {
    const prior = previousUnresolvedById.get(decision.reviewId);
    if (!prior) return true;
    if (
      prior.blocking !== decision.blocking ||
      prior.label !== decision.label ||
      !sameDecisionRevision(prior.revision, decision.revision)
    ) {
      return true;
    }
  }

  return false;
}

function batchUpdatesByReviewId(updates: readonly ReturnUpdate[]): readonly ReturnUpdateBatch[] {
  const grouped = new Map<string | null, ReturnUpdate[]>();

  for (const update of updates) {
    const key = update.reviewId ?? null;
    const bucket = grouped.get(key);
    if (bucket) {
      bucket.push(update);
    } else {
      grouped.set(key, [update]);
    }
  }

  const batches: ReturnUpdateBatch[] = [];
  for (const [reviewId, items] of grouped) {
    batches.push({ reviewId, updates: items });
  }
  return batches;
}

export function summarizeReturn<R extends Revision>(
  lastSeen: ReturnSnapshot<R> | null,
  current: ReturnSnapshot<R>,
): ReturnSummary<R> | null {
  const { pendingDecisions, blockingCount } = partitionPendingDecisions(current.pendingDecisions);

  if (lastSeen === null) {
    if (pendingDecisions.length === 0) return null;
    return {
      hasDeltaSinceLastSeen: false,
      revisionChanged: false,
      pendingDecisions,
      blockingCount,
      updateBatches: [],
      acknowledgment: { ...INITIAL_ACKNOWLEDGMENT },
    };
  }

  const revisionChanged =
    isKnownRevision(lastSeen.revision) &&
    isKnownRevision(current.revision) &&
    lastSeen.revision !== current.revision;

  const seenUpdateIds = new Set(lastSeen.updates.map((update) => update.id));
  const newMaterialUpdates = current.updates.filter(
    (update) => update.material && !seenUpdateIds.has(update.id),
  );
  const updateBatches = batchUpdatesByReviewId(newMaterialUpdates);
  const decisionsChanged = hasPendingDecisionChange(lastSeen.pendingDecisions, pendingDecisions);

  if (!revisionChanged && updateBatches.length === 0 && !decisionsChanged) {
    return null;
  }

  return {
    hasDeltaSinceLastSeen: true,
    revisionChanged,
    pendingDecisions,
    blockingCount,
    updateBatches,
    acknowledgment: { ...INITIAL_ACKNOWLEDGMENT },
  };
}
