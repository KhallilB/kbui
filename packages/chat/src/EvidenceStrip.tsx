import {
  type AssessedCheck,
  assessEvidence,
  type Check,
  type Freshness,
  type Outcome,
  type Revision,
} from "@kb.ui/chat-core";
import * as React from "react";

const GLYPHS: Record<Outcome, string> = {
  passed: "M4.6 8.3 7 10.6l4.5-5",
  failed: "m5.4 5.4 5.2 5.2m0-5.2-5.2 5.2",
  running: "M8 4.6V8l2.2 1.4",
  unknown: "M6.4 6.4a1.7 1.7 0 1 1 2.3 1.7c-.5.2-.7.5-.7 1M8 11.2v.1",
};
const RESULT_WORDS: Record<Outcome, string> = {
  passed: "Passed on",
  failed: "Failed on",
  running: "Checking",
  unknown: "No result for",
};

export function EvidenceMark(p: { readonly outcome: Outcome; readonly freshness: Freshness }) {
  return (
    <span
      className="kb-chat-mark"
      data-outcome={p.outcome}
      data-freshness={p.freshness}
      aria-hidden="true"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d={GLYPHS[p.outcome]} />
      </svg>
    </span>
  );
}

export function summarizeChecks<R extends Revision>(
  assessed: readonly AssessedCheck<R>[],
): { readonly freshness: Freshness; readonly outcome: Outcome } {
  const freshness: Freshness = assessed.some((c) => c.freshness === "stale")
    ? "stale"
    : assessed.length === 0 || assessed.some((c) => c.freshness === "unknown")
      ? "unknown"
      : "fresh";
  const outcome: Outcome = assessed.some(
    (c) => c.freshness === "fresh" && c.check.outcome === "failed",
  )
    ? "failed"
    : assessed.some((c) => c.check.outcome === "running")
      ? "running"
      : assessed.length > 0 && assessed.every((c) => c.check.outcome === "passed")
        ? "passed"
        : "unknown";
  return { freshness, outcome };
}

function formatResult<R extends Revision>({ check, freshness }: AssessedCheck<R>): React.ReactNode {
  if (freshness === "unknown" || check.coveredRevision === null)
    return check.outcome === "running" ? "Checking" : "Not known";
  const rev = <span className="kb-chat-id">{String(check.coveredRevision)}</span>;
  const verb = RESULT_WORDS[check.outcome];
  return freshness === "stale" ? (
    <>
      Stale, {verb.toLowerCase()} {rev}
    </>
  ) : (
    <>
      {verb} {rev}
    </>
  );
}

export interface EvidenceStripProps<R extends Revision = Revision>
  extends Omit<React.ComponentPropsWithoutRef<"ul">, "children"> {
  readonly checks: readonly Check<R>[];
  readonly currentRevision: R | null;
  readonly assessed?: readonly AssessedCheck<R>[] | undefined;
  readonly onInspect?: ((check: AssessedCheck<R>) => void) | undefined;
  readonly label?: string | undefined;
}

export function EvidenceStrip<R extends Revision = Revision>({
  checks,
  currentRevision,
  assessed,
  onInspect,
  label,
  className,
  ...props
}: EvidenceStripProps<R>) {
  const items = React.useMemo(
    () => assessed ?? assessEvidence(checks, currentRevision),
    [assessed, checks, currentRevision],
  );
  const summary = summarizeChecks(items);
  return (
    <ul
      {...props}
      className={className ? `kb-chat-checks ${className}` : "kb-chat-checks"}
      aria-label={label}
      data-freshness={summary.freshness}
      data-outcome={summary.outcome}
    >
      {items.map((item) => {
        const { check, freshness } = item;
        const body = (
          <>
            <EvidenceMark outcome={check.outcome} freshness={freshness} />
            <span>{check.name}</span>
            <span
              className="kb-chat-check-result"
              data-outcome={check.outcome}
              data-freshness={freshness}
            >
              {formatResult(item)}
            </span>
            {onInspect && (
              <svg className="kb-chat-icon" viewBox="0 0 16 16" aria-hidden="true">
                <path d="m6 4 4 4-4 4" />
              </svg>
            )}
          </>
        );
        return (
          <li key={check.id}>
            {onInspect ? (
              <button
                type="button"
                className="kb-chat-check"
                data-origin={`check-${check.id}`}
                data-outcome={check.outcome}
                data-freshness={freshness}
                onClick={() => onInspect(item)}
              >
                {body}
              </button>
            ) : (
              <div
                className="kb-chat-check"
                data-outcome={check.outcome}
                data-freshness={freshness}
              >
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
