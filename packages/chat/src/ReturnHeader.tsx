import {
  type PendingDecision,
  type ReturnAcknowledgment,
  type ReturnSnapshot,
  type ReturnSummary,
  type Revision,
  summarizeReturn,
} from "@kb.ui/chat-core";
import { Button } from "@kb.ui/react";
import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
} from "react";

export type ReturnHeaderTone = "current" | "behind" | "failed";

export interface ReturnHeaderRuler<R extends Revision = Revision> {
  readonly revisions: readonly R[];
  readonly coveredRevision: R | null;
  readonly currentRevision: R | null;
  readonly tone?: ReturnHeaderTone | undefined;
}

export interface ReturnHeaderLabels<R extends Revision = Revision> {
  readonly returningLabel?: string | undefined;
  readonly firstVisitLabel?: string | undefined;
  readonly firstVisitPending?: ReactNode | undefined;
  readonly returningPending?: ReactNode | undefined;
  readonly showAction?: string | undefined;
  readonly dismissAction?: string | undefined;
  readonly revisionChanged?: ((revision: R) => ReactNode) | undefined;
  readonly decisionsChanged?: ReactNode | undefined;
}

export interface ReturnSeenEvent<R extends Revision = Revision> {
  readonly snapshot: ReturnSnapshot<R>;
  readonly summary: ReturnSummary<R>;
  readonly acknowledgment: ReturnAcknowledgment;
}

export interface ReturnHeaderProps<R extends Revision = Revision>
  extends Omit<ComponentPropsWithoutRef<"section">, "children" | "aria-label"> {
  readonly lastSeen: ReturnSnapshot<R> | null;
  readonly current: ReturnSnapshot<R>;
  readonly visible?: boolean | undefined;
  readonly changeSummary?: ReactNode | undefined;
  readonly formatChangeSummary?: ((summary: ReturnSummary<R>) => ReactNode) | undefined;
  readonly ruler?: ReturnHeaderRuler<R> | undefined;
  readonly labels?: ReturnHeaderLabels<R> | undefined;
  readonly onShowReview?:
    | ((decision: PendingDecision<R>, summary: ReturnSummary<R>) => void)
    | undefined;
  readonly onDismiss?: ((summary: ReturnSummary<R>) => void) | undefined;
  readonly onAdvanceSeen?: ((event: ReturnSeenEvent<R>) => void) | undefined;
}

const VIEWED_ACKNOWLEDGMENT: ReturnAcknowledgment = Object.freeze({
  viewed: true,
  explicitlyReviewed: false,
  authorized: false,
});

function isKnownRevision<R extends Revision>(revision: R | null): revision is R {
  return revision !== null && (typeof revision !== "number" || Number.isFinite(revision));
}

function formatUpdateBatches<R extends Revision>(summary: ReturnSummary<R>): string | null {
  const parts: string[] = [];
  for (const batch of summary.updateBatches) {
    for (const update of batch.updates) {
      const text = update.summary.trim().replace(/\.+$/, "");
      if (text.length > 0) parts.push(text);
    }
  }
  if (parts.length === 0) return null;
  const joined = parts.join(". ");
  return /[.!?]$/.test(joined) ? joined : `${joined}.`;
}

function resolveRuler<R extends Revision>(
  ruler: ReturnHeaderRuler<R> | undefined,
): { readonly covered: number; readonly current: number; readonly tone: ReturnHeaderTone } | null {
  if (!ruler || ruler.revisions.length === 0) return null;
  if (!isKnownRevision(ruler.coveredRevision) || !isKnownRevision(ruler.currentRevision)) {
    return null;
  }
  const coveredIndex = ruler.revisions.indexOf(ruler.coveredRevision);
  const currentIndex = ruler.revisions.indexOf(ruler.currentRevision);
  if (coveredIndex < 0 || currentIndex < 0) return null;
  const denominator = ruler.revisions.length - 0.1;
  return {
    covered: (coveredIndex + 0.6) / denominator,
    current: (currentIndex + 0.6) / denominator,
    tone: ruler.tone ?? (ruler.coveredRevision === ruler.currentRevision ? "current" : "behind"),
  };
}

function resolveChangeLine<R extends Revision>(
  summary: ReturnSummary<R>,
  current: ReturnSnapshot<R>,
  changeSummary: ReactNode | undefined,
  formatChangeSummary: ((summary: ReturnSummary<R>) => ReactNode) | undefined,
  labels: ReturnHeaderLabels<R> | undefined,
): ReactNode {
  if (formatChangeSummary) return formatChangeSummary(summary);
  if (changeSummary !== undefined) return changeSummary;
  const fromUpdates = formatUpdateBatches(summary);
  if (fromUpdates !== null) return fromUpdates;
  if (summary.revisionChanged && isKnownRevision(current.revision)) {
    return labels?.revisionChanged
      ? labels.revisionChanged(current.revision)
      : `Moved to ${String(current.revision)}.`;
  }
  return summary.pendingDecisions.length === 0
    ? (labels?.decisionsChanged ?? "Pending decisions changed.")
    : null;
}

export function ReturnHeader<R extends Revision = Revision>({
  lastSeen,
  current,
  visible = true,
  changeSummary,
  formatChangeSummary,
  ruler,
  labels,
  onShowReview,
  onDismiss,
  onAdvanceSeen,
  className,
  ...props
}: ReturnHeaderProps<R>) {
  const summary = useMemo(() => summarizeReturn(lastSeen, current), [lastSeen, current]);
  const rootRef = useRef<HTMLElement>(null);
  const lastNotifiedRef = useRef<ReturnSnapshot<R> | null>(null);
  const onAdvanceSeenRef = useRef(onAdvanceSeen);
  onAdvanceSeenRef.current = onAdvanceSeen;
  const hasAdvanceSeen = onAdvanceSeen !== undefined;

  useEffect(() => {
    if (!visible || props.hidden || props.inert || !summary || !hasAdvanceSeen) return;
    const callback = onAdvanceSeenRef.current;
    if (!callback) return;
    const node = rootRef.current;
    if (
      node &&
      (node.hidden ||
        node.closest("[hidden]") !== null ||
        node.hasAttribute("inert") ||
        node.closest("[inert]") !== null)
    ) {
      return;
    }
    if (lastNotifiedRef.current === current) return;
    lastNotifiedRef.current = current;
    callback({
      snapshot: current,
      summary,
      acknowledgment: { ...VIEWED_ACKNOWLEDGMENT },
    });
  }, [current, hasAdvanceSeen, props.hidden, props.inert, summary, visible]);

  if (!visible || !summary) return null;

  const isFirstVisit = !summary.hasDeltaSinceLastSeen;
  const primaryDecision = summary.pendingDecisions[0];
  const accessibleName = isFirstVisit
    ? (labels?.firstVisitLabel ?? "Waiting on you")
    : (labels?.returningLabel ?? "Since you left");
  const changeLine = isFirstVisit
    ? null
    : resolveChangeLine(summary, current, changeSummary, formatChangeSummary, labels);
  const pendingLine = primaryDecision
    ? isFirstVisit
      ? (labels?.firstVisitPending ?? "A review needs you.")
      : (labels?.returningPending ?? "Your review needs another look.")
    : null;
  const rulerMetrics = resolveRuler(ruler);

  return (
    <section
      {...props}
      ref={rootRef}
      className={className ? `kb-chat-return ${className}` : "kb-chat-return"}
      aria-label={accessibleName}
    >
      {rulerMetrics && (
        <div
          className="kb-chat-ruler"
          data-tone={rulerMetrics.tone}
          aria-hidden="true"
          style={
            {
              "--kb-chat-covered": rulerMetrics.covered,
              "--kb-chat-current": rulerMetrics.current,
            } as CSSProperties
          }
        >
          <span className="kb-chat-ruler-gap" />
          <span className="kb-chat-ruler-bar" />
          <span className="kb-chat-ruler-index" />
        </div>
      )}
      <div>
        {changeLine !== null && <p>{changeLine}</p>}
        {pendingLine !== null && <p>{pendingLine}</p>}
      </div>
      {primaryDecision && onShowReview && (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onShowReview(primaryDecision, summary)}
        >
          {labels?.showAction ?? "Show me"}
        </Button>
      )}
      {onDismiss && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={labels?.dismissAction ?? "Dismiss"}
          onClick={() => onDismiss(summary)}
        >
          <svg
            className="kb-chat-icon"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="m4.5 4.5 7 7m0-7-7 7" />
          </svg>
        </Button>
      )}
    </section>
  );
}
