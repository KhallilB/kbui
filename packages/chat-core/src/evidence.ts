import { type AssessedCheck, type Check, isKnownRevision, type Revision } from "./types";

function isUncertifiableSource(source: string): boolean {
  const normalized = source.trim().toLowerCase();
  return (
    normalized === "" ||
    normalized === "assistant" ||
    normalized === "prose" ||
    normalized.startsWith("assistant-") ||
    normalized.startsWith("assistant_") ||
    normalized.startsWith("assistant ")
  );
}

function assessSingleCheck<R extends Revision>(
  check: Check<R>,
  currentRevision: R | null,
): AssessedCheck<R> {
  if (isUncertifiableSource(check.source)) {
    // Assistant prose or blank sources can never certify a check as fresh or passed.
    const safeCheck: Check<R> =
      check.outcome === "passed" ? { ...check, outcome: "unknown" } : check;
    return {
      check: safeCheck,
      freshness: "unknown",
      currentRevision,
      reason:
        check.source.trim() === ""
          ? "Missing check source cannot certify a check"
          : "Assistant prose cannot certify a check",
    };
  }

  if (!isKnownRevision(check.coveredRevision) || !isKnownRevision(currentRevision)) {
    return {
      check,
      freshness: "unknown",
      currentRevision,
      reason: "Cannot determine freshness without both covered and current revisions",
    };
  }

  if (check.coveredRevision === currentRevision) {
    return {
      check,
      freshness: "fresh",
      currentRevision,
      reason: "Check covers the current revision",
    };
  }

  return {
    check,
    freshness: "stale",
    currentRevision,
    reason: "Check covers a different revision than the current target",
  };
}

export function assessEvidence<R extends Revision>(
  checks: readonly Check<R>[],
  currentRevision: R | null,
): readonly AssessedCheck<R>[] {
  return checks.map((check) => assessSingleCheck(check, currentRevision));
}
