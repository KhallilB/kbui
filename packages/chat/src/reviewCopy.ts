import type {
  ReceiptStatus,
  ReviewBlockReason,
  ReviewComparison,
  Revision,
} from "@kb.ui/chat-core";

export const isKnown = <R extends Revision>(r: R | null | undefined): r is R =>
  r != null && (typeof r !== "number" || Number.isFinite(r));

export function resolveReviewRuler<R extends Revision>(
  revisions: readonly R[] | undefined,
  cmp: ReviewComparison<R>,
  current: R | null,
) {
  if (!revisions?.length || !cmp.hasChecks || !isKnown(current)) return null;
  const curIdx = revisions.indexOf(current);
  if (curIdx < 0) return null;
  let minIdx = Number.POSITIVE_INFINITY;
  for (const { check, freshness } of cmp.checks) {
    if (freshness === "unknown" || !isKnown(check.coveredRevision)) return null;
    const idx = revisions.indexOf(check.coveredRevision);
    if (idx < 0) return null;
    if (idx < minIdx) minIdx = idx;
  }
  const denom = revisions.length - 0.1;
  const failed = cmp.checks.some((c) => c.freshness === "fresh" && c.check.outcome === "failed");
  const tone = failed ? "failed" : minIdx === curIdx ? "current" : "behind";
  return {
    covered: (minIdx + 0.6) / denom,
    current: (curIdx + 0.6) / denom,
    coveredRevision: revisions[minIdx] ?? null,
    tone: tone as "failed" | "current" | "behind",
  };
}

export interface ReviewCopyInput<R extends Revision> {
  readonly cmp: ReviewComparison<R>;
  readonly blocked: ReviewBlockReason | undefined;
  readonly receipt: ReceiptStatus | null;
  readonly overdue: boolean;
  readonly noun: string;
  readonly app: string;
  readonly next: R | null | undefined;
  readonly applied: R | null | undefined;
  readonly failureReason: string | undefined;
}

export function buildReviewCopy<R extends Revision>(
  p: ReviewCopyInput<R>,
): { readonly first: string; readonly second: string | null; readonly reason: string | null } {
  const { cmp, blocked, receipt, overdue, noun, app, next, applied, failureReason } = p;
  const { baseRevision: base, currentRevision: cur } = cmp.drift;
  const rev = (r: R | null | undefined) => `${noun} ${String(r)}`;
  const noChecks = cmp.checksProvided === false;
  const failing = cmp.checks.find(
    (c) => c.freshness === "fresh" && c.check.outcome === "failed",
  )?.check;
  const coversBase = (c: (typeof cmp.checks)[number]) =>
    isKnown(base) && c.freshness !== "unknown" && c.check.coveredRevision === base;
  const baseFirst = noChecks
    ? `Made from ${rev(base)}.`
    : cmp.checks.some((c) => coversBase(c) && c.check.outcome === "running")
      ? `Checking ${rev(base)}.`
      : cmp.checks.length > 0 &&
          cmp.checks.every((c) => coversBase(c) && c.check.outcome === "passed")
        ? `${cmp.checks.length === 1 ? `${cmp.checks[0]?.check.name} passed` : "Checks passed"} on ${rev(base)}.`
        : cmp.checks.some(coversBase)
          ? `Checked on ${rev(base)}.`
          : `Made from ${rev(base)}.`;
  const reason: string | null =
    blocked === "drifted"
      ? noChecks
        ? `Apply is off: this was made from an older ${noun}.`
        : `Apply is off: nothing has checked ${rev(cur)}.`
      : blocked === "unknown-revision"
        ? !isKnown(base)
          ? "Apply is off: it isn’t known what this was made from."
          : `Apply is off: the current ${noun} isn’t known.`
        : blocked === "failed"
          ? `Apply is off: ${(failing?.name ?? "a check").toLowerCase()} fails on ${rev(cur)}.`
          : blocked === "running"
            ? `Apply is off until ${rev(cur)} is checked.`
            : blocked === "unproven"
              ? `Apply is off: a check hasn’t covered ${rev(cur)}.`
              : isKnown(next)
                ? `Saves as ${rev(next)}.`
                : null;
  const decided = isKnown(base) ? `Decided on ${rev(base)}.` : null;
  if (overdue)
    return {
      first: baseFirst,
      second: `${app} hasn’t said if it saved.`,
      reason: "It may have saved. Check before you try again.",
    };
  if (receipt === "applied")
    return {
      first: `Applied as ${rev(applied ?? cur ?? base)}.`,
      second: noChecks ? "No checks ran on it." : `The checks behind it covered ${rev(base)}.`,
      reason: decided,
    };
  if (receipt === "rejected")
    return { first: "Rejected.", second: `Nothing changed in ${app}.`, reason: decided };
  if (receipt === "superseded")
    return {
      first: "A newer proposal replaced this one.",
      second: "Nothing was applied.",
      reason: null,
    };
  if (receipt === "conflict")
    return {
      first: `Not applied. ${noun.charAt(0).toUpperCase()}${noun.slice(1)} ${String(cur)} got there first.`,
      second: "Nothing was overwritten.",
      reason,
    };
  if (receipt === "failed")
    return {
      first: `Not applied. ${app} couldn’t save it.`,
      second: failureReason ?? null,
      reason,
    };
  if (receipt === "unconfirmed" || receipt === "received")
    return {
      first: baseFirst,
      second: `Waiting for ${app} to save it.`,
      reason: "You can keep working. This card updates itself.",
    };
  if (blocked === "unknown-revision") {
    const unknownCur = `The current ${noun} isn’t known.`;
    return !isKnown(base)
      ? {
          first: `This was made from an unknown ${noun}.`,
          second: isKnown(cur) ? `You’re looking at ${String(cur)}.` : unknownCur,
          reason,
        }
      : { first: baseFirst, second: unknownCur, reason };
  }
  if (blocked === "drifted")
    return { first: baseFirst, second: `You’re looking at ${String(cur)}.`, reason };
  if (blocked === "running")
    return { first: `Checking ${rev(cur)} now.`, second: "Results appear as they land.", reason };
  if (blocked === "failed")
    return {
      first: `${failing?.name ?? "Check"} failed on ${rev(cur)}.`,
      second: failureReason ?? null,
      reason,
    };
  if (blocked === "unproven")
    return {
      first: `Some checks haven’t covered ${rev(cur)}.`,
      second: "Recheck runs them all.",
      reason,
    };
  return { first: baseFirst, second: "That’s the one you’re looking at.", reason };
}

export interface ReviewSwapCopy {
  readonly copy: {
    readonly first: string;
    readonly second: string | null;
    readonly reason: string | null;
  };
  readonly firstKey: string;
  readonly first: Readonly<Record<string, string>>;
  readonly secondKey: string;
  readonly second: Readonly<Record<string, string>>;
  readonly reasonKey: string;
  readonly reason: Readonly<Record<string, string>>;
}

export function buildReviewSwap<R extends Revision>(p: ReviewCopyInput<R>): ReviewSwapCopy {
  const copy = buildReviewCopy(p);
  const { cmp, blocked, receipt, overdue, noun, next } = p;
  const { baseRevision: base, currentRevision: cur } = cmp.drift;
  const refRev = isKnown(cur) ? cur : base;
  const rev = (r: R | null | undefined) => `${noun} ${String(r)}`;
  const noChecks = cmp.checksProvided === false;
  const viewKey = overdue ? "overdue" : (receipt ?? blocked ?? "ready");

  const baseCopy = buildReviewCopy({ ...p, blocked: undefined, receipt: null, overdue: false });
  const first: Record<string, string> = { ready: baseCopy.first };
  const second: Record<string, string> = {
    ready: "That’s the one you’re looking at.",
    drifted: `You’re looking at ${String(refRev)}.`,
  };
  const reason: Record<string, string> = {
    ready: isKnown(next) ? `Saves as ${rev(next)}.` : "",
    drifted: noChecks
      ? `Apply is off: this was made from an older ${noun}.`
      : `Apply is off: nothing has checked ${rev(refRev)}.`,
  };
  if (!noChecks) {
    first.running = `Checking ${rev(refRev)} now.`;
    first.unproven = `Some checks haven’t covered ${rev(refRev)}.`;
    second.running = "Results appear as they land.";
    second.unproven = "Recheck runs them all.";
    reason.running = `Apply is off until ${rev(refRev)} is checked.`;
    reason.unproven = `Apply is off: a check hasn’t covered ${rev(refRev)}.`;
  }

  const firstKey = copy.first === first.ready ? "ready" : viewKey;
  if (!(firstKey in first) || first[firstKey] !== copy.first) first[firstKey] = copy.first;

  const secondText = copy.second ?? "";
  const secondKey = viewKey;
  if (!(secondKey in second) || second[secondKey] !== secondText) second[secondKey] = secondText;

  const reasonText = copy.reason ?? "";
  const reasonKey = viewKey;
  if (!(reasonKey in reason) || reason[reasonKey] !== reasonText) reason[reasonKey] = reasonText;

  return { copy, firstKey, first, secondKey, second, reasonKey, reason };
}
