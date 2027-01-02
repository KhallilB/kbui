export interface InboxEntry {
  readonly id: string;
  readonly reviewId: string;
  /** True while someone still has to answer or decide before this can proceed. */
  readonly needs: boolean;
  readonly at: number;
  /** How many other pieces of work wait on this entry; supplied by the host. */
  readonly blocks: number;
}

export interface InboxNewsRow<T extends InboxEntry = InboxEntry> {
  readonly reviewId: string;
  readonly latest: T;
  readonly count: number;
}

export interface GroupedInbox<T extends InboxEntry = InboxEntry> {
  readonly waiting: readonly T[];
  readonly news: readonly InboxNewsRow<T>[];
}

const finite = (n: number): number => (Number.isFinite(n) ? n : 0);

const compareWaiting = (a: InboxEntry, b: InboxEntry): number =>
  finite(b.blocks) - finite(a.blocks) || finite(a.at) - finite(b.at);

/** Orders entries that need a person and groups non-waiting updates by review. */
export function groupInbox<T extends InboxEntry>(
  entries: readonly T[],
  shownOrder?: readonly string[],
): GroupedInbox<T> {
  let waiting: T[];
  if (shownOrder && shownOrder.length > 0) {
    const byId = new Map<string, T>();
    for (const entry of entries) byId.set(entry.id, entry);
    const pinned: T[] = [];
    const seenIds = new Set<string>();
    for (const id of shownOrder) {
      if (seenIds.has(id)) continue;
      const entry = byId.get(id);
      if (!entry) continue;
      seenIds.add(id);
      pinned.push(entry);
    }
    const arrivals = entries.filter((e) => e.needs && !seenIds.has(e.id)).sort(compareWaiting);
    waiting = [...pinned, ...arrivals];
  } else {
    waiting = entries.filter((e) => e.needs).sort(compareWaiting);
  }

  const waitingReviewIds = new Set(waiting.map((e) => e.reviewId));
  const newsByReview = new Map<string, { latest: T; count: number }>();
  for (const entry of entries) {
    if (waitingReviewIds.has(entry.reviewId)) continue;
    const prev = newsByReview.get(entry.reviewId);
    const latest = prev && finite(prev.latest.at) > finite(entry.at) ? prev.latest : entry;
    newsByReview.set(entry.reviewId, { latest, count: (prev?.count ?? 0) + 1 });
  }

  const news: InboxNewsRow<T>[] = [...newsByReview.entries()]
    .map(([reviewId, row]) => ({ reviewId, latest: row.latest, count: row.count }))
    .sort((a, b) => finite(b.latest.at) - finite(a.latest.at));

  return { waiting, news };
}
