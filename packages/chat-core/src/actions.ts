import type { ReviewComparison, Revision } from "./types";

export type ReviewActionId = "reject" | "approve" | "recheck" | "compare" | "inspect";

export type ReviewBlockReason = "drifted" | "unknown-revision" | "failed" | "running" | "unproven";

export interface ReviewAction {
  readonly id: ReviewActionId;
  readonly primary: boolean;
  readonly disabled: boolean;
  readonly disabledReason?: ReviewBlockReason | undefined;
}

export type ReviewActionAvailability = Readonly<
  Partial<Record<ReviewActionId, boolean | undefined>>
>;

const NEXT_STEP: Readonly<Record<ReviewBlockReason, ReviewActionId>> = {
  drifted: "compare",
  "unknown-revision": "compare",
  failed: "inspect",
  running: "recheck",
  unproven: "recheck",
};

function makeAction(
  id: ReviewActionId,
  primary: boolean,
  disabledReason?: ReviewBlockReason,
): ReviewAction {
  return {
    id,
    primary,
    disabled: disabledReason !== undefined,
    disabledReason,
  };
}

function resolveBlockReason<R extends Revision>(
  comparison: ReviewComparison<R>,
): ReviewBlockReason | undefined {
  if (comparison.drift.status === "drifted") return "drifted";
  if (comparison.drift.status !== "current") return "unknown-revision";
  if (
    comparison.checks.some((item) => item.freshness === "fresh" && item.check.outcome === "failed")
  ) {
    return "failed";
  }
  if (comparison.checks.some((item) => item.check.outcome === "running")) {
    return "running";
  }
  if (comparison.checks.length === 0) {
    // Fail closed unless compareReviews explicitly recorded a drift-only host.
    return comparison.checksProvided === false ? undefined : "unproven";
  }
  const proven = comparison.checks.every(
    (item) => item.freshness === "fresh" && item.check.outcome === "passed",
  );
  return proven ? undefined : "unproven";
}

function filterAvailable(
  actions: readonly ReviewAction[],
  available?: ReviewActionAvailability,
): readonly ReviewAction[] {
  if (available === undefined) return actions;

  const kept = actions.filter((action) => available[action.id] === true);
  if (kept.some((action) => action.primary)) return kept;

  let fallbackIndex = -1;
  for (let i = kept.length - 1; i >= 0; i -= 1) {
    const action = kept[i];
    if (action !== undefined && !action.disabled && action.id !== "reject") {
      fallbackIndex = i;
      break;
    }
  }

  if (fallbackIndex === -1) return kept;
  return kept.map((action, index) =>
    index === fallbackIndex ? { ...action, primary: true } : action,
  );
}

/** Order review actions with the safe next step last and approve gated on current proof. */
export function reviewActions<R extends Revision = Revision>(
  comparison: ReviewComparison<R>,
  available?: ReviewActionAvailability | undefined,
): readonly ReviewAction[] {
  const blocked = resolveBlockReason(comparison);
  if (blocked === undefined) {
    return filterAvailable([makeAction("reject", false), makeAction("approve", true)], available);
  }

  const next = NEXT_STEP[blocked];
  const actions: ReviewAction[] = [
    makeAction("reject", false),
    makeAction("approve", false, blocked),
    makeAction("recheck", next === "recheck", blocked === "running" ? blocked : undefined),
  ];
  if (next !== "recheck") {
    actions.push(makeAction(next, true));
  }
  return filterAvailable(actions, available);
}
