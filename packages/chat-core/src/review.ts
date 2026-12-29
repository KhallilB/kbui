import { assessEvidence } from "./evidence";
import {
  type Check,
  isKnownRevision,
  type ReviewComparison,
  type ReviewDrift,
  type Revision,
} from "./types";

function assessDrift<R extends Revision>(
  baseRevision: R | null,
  currentRevision: R | null,
): ReviewDrift<R> {
  if (!isKnownRevision(baseRevision) || !isKnownRevision(currentRevision)) {
    return {
      status: "unknown",
      baseRevision,
      currentRevision,
      reason: "Cannot determine target drift without both base and current revisions",
    };
  }

  if (baseRevision === currentRevision) {
    return {
      status: "current",
      baseRevision,
      currentRevision,
      reason: "Target matches proposal base revision",
    };
  }

  return {
    status: "drifted",
    baseRevision,
    currentRevision,
    reason: "Target revision changed since proposal was created",
  };
}

export function compareReviews<R extends Revision>(
  baseRevision: R | null,
  currentRevision: R | null,
  checks?: readonly Check<R>[] | undefined,
): ReviewComparison<R> {
  const drift = assessDrift(baseRevision, currentRevision);
  const checksProvided = checks !== undefined;
  const assessed = assessEvidence(checks ?? [], currentRevision);

  return {
    drift,
    checks: assessed,
    checksProvided,
    hasChecks: assessed.length > 0,
    hasStaleChecks: assessed.some((item) => item.freshness === "stale"),
    hasFailedChecks: assessed.some((item) => item.check.outcome === "failed"),
    hasRunningChecks: assessed.some((item) => item.check.outcome === "running"),
    hasUnknownFreshness: assessed.some((item) => item.freshness === "unknown"),
  };
}
