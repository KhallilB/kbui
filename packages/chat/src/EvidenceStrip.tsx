import {
  type AssessedCheck,
  assessEvidence,
  type Check,
  type Freshness,
  type Outcome,
  type Revision,
  resolveCoveredRevision,
} from "@kb.ui/chat-core";
import * as React from "react";
import { CoverageRuler, type CoverageRulerTone } from "./CoverageRuler";
import { Swap } from "./Swap";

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

function formatResultOptions<R extends Revision>({ check }: AssessedCheck<R>) {
  if (check.coveredRevision === null) {
    const label = check.outcome === "running" ? "Checking" : "Not known";
    return { fresh: label, stale: label, unknown: label };
  }
  const rev = <span className="kb-chat-id">{String(check.coveredRevision)}</span>;
  const verb = RESULT_WORDS[check.outcome];
  return {
    fresh: (
      <>
        {verb} {rev}
      </>
    ),
    stale: (
      <>
        Stale, {verb.toLowerCase()} {rev}
      </>
    ),
    unknown: check.outcome === "running" ? "Checking" : "Not known",
  };
}

const isKnown = <R extends Revision>(v: R | null | undefined): v is R =>
  v != null && (typeof v !== "number" || Number.isFinite(v));

function summarizeRevisions<R extends Revision>(
  items: readonly AssessedCheck<R>[],
  covered: R | null | undefined,
  current: R | null,
  noun: string,
): string {
  const cur = isKnown(current) ? String(current) : null;
  const revs = new Set<string>();
  if (isKnown(covered)) revs.add(String(covered));
  else
    for (const { check, freshness } of items)
      if (check.outcome !== "running" && freshness !== "unknown" && isKnown(check.coveredRevision))
        revs.add(String(check.coveredRevision));
  const cov = [...revs].join(", ");
  if (!cov)
    return cur ? `No checks cover current ${noun} ${cur}.` : `Current ${noun} is not known.`;
  if (!cur) return `Checks cover ${noun} ${cov}. Current ${noun} is not known.`;
  return cov === cur
    ? `Checks cover ${noun} ${cur}, the current ${noun}.`
    : `Checks cover ${noun} ${cov}; current ${noun} is ${cur}.`;
}

export interface EvidenceStripProps<R extends Revision = Revision>
  extends Omit<React.ComponentPropsWithoutRef<"ul">, "children"> {
  readonly checks: readonly Check<R>[];
  readonly currentRevision: R | null;
  readonly revisions?: readonly R[] | undefined;
  readonly previousCoveredRevision?: R | null | undefined;
  readonly revisionNoun?: string | undefined;
  readonly rulerLabels?: boolean | undefined;
  readonly assessed?: readonly AssessedCheck<R>[] | undefined;
  readonly onInspect?: ((check: AssessedCheck<R>) => void) | undefined;
  readonly label?: string | undefined;
}

export function EvidenceStrip<R extends Revision = Revision>({
  checks,
  currentRevision,
  revisions,
  previousCoveredRevision,
  revisionNoun = "revision",
  rulerLabels = true,
  assessed,
  onInspect,
  label,
  className,
  hidden,
  style,
  ...props
}: EvidenceStripProps<R>) {
  const items = React.useMemo(
    () => assessed ?? assessEvidence(checks, currentRevision),
    [assessed, checks, currentRevision],
  );
  const summary = summarizeChecks(items);
  const covered = revisions
    ? resolveCoveredRevision(revisions, items, previousCoveredRevision)
    : undefined;
  const tone: CoverageRulerTone =
    summary.outcome === "failed"
      ? "failed"
      : isKnown(covered) && covered === currentRevision
        ? "current"
        : "behind";
  const list = (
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
              <Swap show={freshness} options={formatResultOptions(item)} />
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

  return (
    <div className="kb-chat-evidence" hidden={hidden} style={style}>
      {revisions?.length && covered !== undefined ? (
        <CoverageRuler
          revisions={revisions}
          coveredRevision={covered}
          currentRevision={currentRevision}
          tone={tone}
          labels={rulerLabels}
        />
      ) : null}
      <p className="kb-chat-sr">
        {summarizeRevisions(items, covered, currentRevision, revisionNoun)}
      </p>
      {list}
    </div>
  );
}
