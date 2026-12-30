import type { AssessedCheck, Revision } from "./types";

export interface CoveragePositions<R extends Revision = Revision> {
  readonly covered: number;
  readonly current: number;
  readonly coveredIndex: number | null;
  readonly currentIndex: number;
  readonly coveredRevision: R | null;
  readonly currentRevision: R;
  readonly points: readonly { readonly revision: R; readonly position: number }[];
}

const isKnown = <R extends Revision>(v: R | null | undefined): v is R =>
  v != null && (typeof v !== "number" || Number.isFinite(v));
const posAt = (i: number, n: number) => (i + 0.6) / (n - 0.1);

/** Computes [0..1] track positions for the coverage ruler; returns null when no ruler can be drawn. */
export function coveragePositions<R extends Revision>(
  revisions: readonly R[],
  covered: R | null | undefined,
  current: R | null | undefined,
): CoveragePositions<R> | null {
  const n = revisions.length;
  if (n === 0 || !isKnown(current)) return null;
  const currentIndex = revisions.indexOf(current);
  if (currentIndex < 0) return null;
  const coveredIndex = isKnown(covered) ? revisions.indexOf(covered) : null;
  if (coveredIndex !== null && coveredIndex < 0) return null;
  return {
    covered: coveredIndex === null ? 0 : posAt(coveredIndex, n),
    current: posAt(currentIndex, n),
    coveredIndex,
    currentIndex,
    coveredRevision: coveredIndex === null ? null : (covered ?? null),
    currentRevision: current,
    points: revisions.map((revision, i) => ({ revision, position: posAt(i, n) })),
  };
}

/** Resolves oldest finished covered revision; returns null for no bar, undefined if missing from revisions. */
export function resolveCoveredRevision<R extends Revision>(
  revisions: readonly R[],
  assessed: readonly AssessedCheck<R>[],
  previousCovered?: R | null,
): R | null | undefined {
  if (!revisions.length || !assessed.length) return null;
  let [minIdx, hasRunning] = [Number.POSITIVE_INFINITY, false];
  for (const { check, freshness } of assessed) {
    if (check.outcome === "running") {
      hasRunning = true;
      continue;
    }
    if (freshness === "unknown" || !isKnown(check.coveredRevision)) return null;
    const idx = revisions.indexOf(check.coveredRevision);
    if (idx < 0) return undefined;
    if (idx < minIdx) minIdx = idx;
  }
  if (hasRunning && isKnown(previousCovered)) {
    const prevIdx = revisions.indexOf(previousCovered);
    if (prevIdx < 0) return undefined;
    if (prevIdx < minIdx) minIdx = prevIdx;
  }
  return Number.isFinite(minIdx) ? (revisions[minIdx] ?? null) : null;
}
