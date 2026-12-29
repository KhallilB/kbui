import type { DecisionAction } from "./receipts";

export type WireSchemaVersion = string | number;
export type EventDeliveryMode = "live" | "historical";
export type PauseScope = "none" | "review" | "stream";
export type EventReduceStatus =
  | "applied"
  | "duplicate"
  | "buffered"
  | "stale"
  | "historical"
  | "reconciliation-required";
export type ReconciliationReason =
  | "persistent-gap"
  | "gap-timeout"
  | "sequence-conflict"
  | "unknown-decision-event"
  | "unknown-decision-review"
  | "unknown-decision-schema";
export interface StreamRef {
  readonly scope: string;
  readonly streamId: string;
}
export interface ChatEvent extends StreamRef {
  readonly schemaVersion: WireSchemaVersion;
  readonly sequence: number;
  readonly eventId: string;
  readonly type: string;
  readonly reviewId?: string | undefined;
  readonly occurredAt?: string | undefined;
  readonly payload?: unknown;
}
export interface EventReducerOptions {
  readonly maxGapSize?: number | undefined;
  readonly knownDecisionEventTypes?: readonly string[] | undefined;
  readonly reviewRegistrationEventTypes?: readonly string[] | undefined;
  readonly supportedDecisionSchemaVersions?: readonly WireSchemaVersion[] | undefined;
  readonly pausedActionsOnReconcile?: readonly DecisionAction[] | undefined;
}
type ResolvedOptions = {
  readonly [K in keyof EventReducerOptions]-?:
    | Exclude<EventReducerOptions[K], undefined>
    | (K extends "supportedDecisionSchemaVersions" ? null : never);
};
export interface StreamReconciliation {
  readonly status: "idle" | "required";
  readonly snapshotRefreshRequested: boolean;
  readonly reasons: readonly ReconciliationReason[];
  readonly pauseScope: PauseScope;
  readonly pausedActions: readonly DecisionAction[];
  readonly pausedReviewIds: readonly string[];
  readonly expectedSequence: number | null;
  readonly triggerEventId: string | null;
  readonly detail?: string | undefined;
}
export interface StreamReducerState<E extends ChatEvent = ChatEvent> extends StreamRef {
  readonly liveCursor: number | null;
  readonly lastSchemaVersion: WireSchemaVersion | null;
  readonly appliedEvents: readonly E[];
  readonly historicalEvents: readonly E[];
  readonly bufferedEvents: readonly E[];
  readonly liveSeenEventIds: readonly string[];
  readonly historicalSeenEventIds: readonly string[];
  readonly knownReviewIds: readonly string[];
  readonly gapStartSequence: number | null;
  readonly reconciliation: StreamReconciliation;
}
export interface EventReducerState<E extends ChatEvent = ChatEvent> {
  readonly options: ResolvedOptions;
  readonly streams: Readonly<Record<string, StreamReducerState<E>>>;
}
export interface StreamSnapshot<E extends ChatEvent = ChatEvent> extends StreamRef {
  readonly sequence: number;
  readonly schemaVersion?: WireSchemaVersion | undefined;
  readonly knownReviewIds?: readonly string[] | undefined;
  readonly appliedEvents?: readonly E[] | undefined;
  readonly seenEventIds?: readonly string[] | undefined;
}
export interface ActionPauseQuery extends StreamRef {
  readonly action: DecisionAction;
  readonly reviewId?: string | undefined;
}

const DEF_PAUSED: readonly DecisionAction[] = ["approve", "reject", "apply", "recheck"];
const DEF_REGISTER = ["review.created", "review.opened", "decision.requested"] as const;
const DEC_NAMES =
  "requested received approved rejected applied conflict failed superseded updated receipt";
const DEF_DECISION = DEC_NAMES.split(" ").map((s) => `decision.${s}`);
const IDLE: StreamReconciliation = {
  status: "idle",
  snapshotRefreshRequested: false,
  reasons: [],
  pauseScope: "none",
  pausedActions: [],
  pausedReviewIds: [],
  expectedSequence: null,
  triggerEventId: null,
};

const uniq = <T extends string>(xs: readonly T[]): readonly T[] => [...new Set(xs)];
const hasText = (v: string | undefined): v is string => typeof v === "string" && v.trim() !== "";
// JSON array key prevents delimiter collisions across arbitrary scope/streamId values.
const sKey = (scope: string, streamId: string) => JSON.stringify([scope, streamId]);
type ActivePause = StreamReconciliation & { readonly pauseScope: Exclude<PauseScope, "none"> };
const isPaused = (r: StreamReconciliation | undefined): r is ActivePause =>
  r?.status === "required" && r.pauseScope !== "none";
const fail = (ok: boolean, msg: string) => {
  if (!ok) throw new Error(msg);
};
const reqSeq = (n: number) => fail(Number.isSafeInteger(n) && n >= 0, "Invalid sequence");
const reqSchema = (v: WireSchemaVersion) => {
  fail(typeof v === "number" ? Number.isFinite(v) && v >= 0 : hasText(v), "Invalid schemaVersion");
  return v;
};
const put = <E extends ChatEvent>(st: EventReducerState<E>, s: StreamReducerState<E>) => ({
  ...st,
  streams: { ...st.streams, [sKey(s.scope, s.streamId)]: s },
});
const sortAdd = <E extends ChatEvent>(xs: readonly E[], ev: E) =>
  [...xs, ev].sort((a, b) => a.sequence - b.sequence);
const resolve = <E extends ChatEvent>(st: EventReducerState<E>, scope: string, streamId: string) =>
  getStreamState(st, scope, streamId) ?? {
    scope,
    streamId,
    liveCursor: null,
    lastSchemaVersion: null,
    appliedEvents: [],
    historicalEvents: [],
    bufferedEvents: [],
    liveSeenEventIds: [],
    historicalSeenEventIds: [],
    knownReviewIds: [],
    gapStartSequence: null,
    reconciliation: IDLE,
  };
function checkDecision(known: readonly string[], ev: ChatEvent, opt: ResolvedOptions) {
  const { type: t, schemaVersion: sv, reviewId: rev } = ev;
  if (t !== "decision" && !t.startsWith("decision.") && !t.startsWith("review.decision."))
    return null;
  if (opt.supportedDecisionSchemaVersions?.includes(sv) === false)
    return ["unknown-decision-schema", `Unsupported schemaVersion "${String(sv)}"`] as const;
  if (!opt.knownDecisionEventTypes.includes(t))
    return ["unknown-decision-event", `Unknown decision type "${t}"`] as const;
  if (!hasText(rev)) return ["unknown-decision-review", `Missing reviewId on "${t}"`] as const;
  if (!opt.reviewRegistrationEventTypes.includes(t) && !known.includes(rev))
    return ["unknown-decision-review", `Unknown reviewId "${rev}"`] as const;
  return null;
}
function enterReconcile<E extends ChatEvent>(
  s: StreamReducerState<E>,
  opt: ResolvedOptions,
  reason: ReconciliationReason,
  meta: { detail: string; exp: number | null; trig: string | null; rev?: string | undefined },
): StreamReducerState<E> {
  const p = s.reconciliation;
  const r = hasText(meta.rev) ? meta.rev : undefined;
  const pauseScope = p.pauseScope === "stream" || !r ? "stream" : "review";
  const pausedReviewIds =
    pauseScope === "stream" || !r ? p.pausedReviewIds : uniq([...p.pausedReviewIds, r]);
  return {
    ...s,
    reconciliation: {
      status: "required",
      snapshotRefreshRequested: true,
      reasons: uniq([...p.reasons, reason]),
      pauseScope,
      pausedActions: opt.pausedActionsOnReconcile,
      pausedReviewIds,
      expectedSequence: p.expectedSequence ?? meta.exp,
      triggerEventId: p.triggerEventId ?? meta.trig,
      detail: meta.detail,
    },
  };
}

export function createEventReducerState<E extends ChatEvent = ChatEvent>(
  opt: EventReducerOptions = {},
): EventReducerState<E> {
  const maxGapSize = opt.maxGapSize ?? 4;
  fail(Number.isSafeInteger(maxGapSize) && maxGapSize >= 0, "Invalid maxGapSize");
  return {
    options: {
      maxGapSize,
      knownDecisionEventTypes: uniq(opt.knownDecisionEventTypes ?? DEF_DECISION),
      reviewRegistrationEventTypes: uniq(opt.reviewRegistrationEventTypes ?? DEF_REGISTER),
      supportedDecisionSchemaVersions: opt.supportedDecisionSchemaVersions?.map(reqSchema) ?? null,
      pausedActionsOnReconcile: uniq(opt.pausedActionsOnReconcile ?? DEF_PAUSED),
    },
    streams: {},
  };
}
export function getStreamState<E extends ChatEvent>(
  st: EventReducerState<E>,
  scope: string,
  id: string,
) {
  const k = sKey(scope, id);
  return Object.hasOwn(st.streams, k) ? st.streams[k] : undefined;
}
export function reduceEvent<E extends ChatEvent = ChatEvent, I extends E = E>(
  state: EventReducerState<E>,
  event: I,
  options: { readonly mode?: EventDeliveryMode | undefined } = {},
) {
  const { scope, streamId, sequence: seq, eventId: id, type, reviewId: rev, schemaVersion } = event;
  reqSchema(schemaVersion);
  reqSeq(seq);
  fail(hasText(scope) && hasText(streamId) && hasText(id) && hasText(type), "Invalid event");
  const s = resolve(state, scope, streamId);
  const opt = state.options;
  const pack = (
    st: StreamReducerState<E>,
    status: EventReduceStatus,
    applied: readonly E[] = [],
  ) => ({
    state: st === s ? state : put(state, st),
    stream: st,
    status,
    appliedEvents: applied,
    snapshotRefreshRequested: st.reconciliation.snapshotRefreshRequested,
    reconciliationReasons: st.reconciliation.reasons,
  });
  const inLive = s.liveSeenEventIds.includes(id) || s.bufferedEvents.some((e) => e.eventId === id);
  if ((options.mode ?? "live") === "historical") {
    if (inLive || s.historicalSeenEventIds.includes(id)) return pack(s, "duplicate");
    const next = {
      ...s,
      historicalEvents: sortAdd(s.historicalEvents, event),
      historicalSeenEventIds: [...s.historicalSeenEventIds, id],
    };
    return pack(next, "historical");
  }
  if (inLive || s.reconciliation.triggerEventId === id) return pack(s, "duplicate");
  if (s.reconciliation.status === "required") {
    const r = s.reconciliation;
    const add = r.pauseScope === "review" && hasText(rev) && !r.pausedReviewIds.includes(rev);
    return pack(
      add ? { ...s, reconciliation: { ...r, pausedReviewIds: [...r.pausedReviewIds, rev] } } : s,
      "reconciliation-required",
    );
  }
  const exp0 = s.liveCursor === null ? seq : s.liveCursor + 1;
  if (seq < exp0) return pack(s, "stale");
  if (seq > exp0) {
    const clash = s.bufferedEvents.some((e) => e.sequence === seq);
    if (clash || seq - exp0 > opt.maxGapSize) {
      const detail = clash ? `Conflicting sequence ${seq}` : `Gap ${exp0}..${seq}`;
      const reason = clash ? "sequence-conflict" : "persistent-gap";
      return pack(
        enterReconcile(s, opt, reason, { detail, exp: exp0, trig: id }),
        "reconciliation-required",
      );
    }
    return pack(
      { ...s, bufferedEvents: sortAdd(s.bufferedEvents, event), gapStartSequence: exp0 },
      "buffered",
    );
  }
  const queue: E[] = [event, ...s.bufferedEvents];
  let cur: StreamReducerState<E> = { ...s, bufferedEvents: [], gapStartSequence: null };
  const applied: E[] = [];
  for (const [i, ev] of queue.entries()) {
    const exp = cur.liveCursor === null ? ev.sequence : cur.liveCursor + 1;
    if (ev.sequence !== exp) {
      cur = { ...cur, bufferedEvents: queue.slice(i), gapStartSequence: exp };
      break;
    }
    const prob = checkDecision(cur.knownReviewIds, ev, opt);
    if (prob) {
      // Drop queued tail so a quarantined decision event is never mistaken for a sequence gap.
      const meta = { detail: prob[1], exp, trig: ev.eventId, rev: ev.reviewId };
      return pack(enterReconcile(cur, opt, prob[0], meta), "reconciliation-required", applied);
    }
    const addRev = opt.reviewRegistrationEventTypes.includes(ev.type) && hasText(ev.reviewId);
    const knownReviewIds = addRev
      ? uniq([...cur.knownReviewIds, ev.reviewId as string])
      : cur.knownReviewIds;
    cur = {
      ...cur,
      liveCursor: ev.sequence,
      lastSchemaVersion: ev.schemaVersion,
      appliedEvents: [...cur.appliedEvents, ev],
      liveSeenEventIds: [...cur.liveSeenEventIds, ev.eventId],
      knownReviewIds,
    };
    applied.push(ev);
  }
  return pack(cur, "applied", applied);
}
export function applyHistoricalPage<E extends ChatEvent = ChatEvent, I extends E = E>(
  st: EventReducerState<E>,
  events: readonly I[],
) {
  const addedEvents: E[] = [];
  let cur = st;
  for (const ev of events) {
    const res = reduceEvent(cur, ev, { mode: "historical" });
    cur = res.state;
    if (res.status !== "duplicate") addedEvents.push(ev);
  }
  return { state: cur, addedEvents, duplicateCount: events.length - addedEvents.length };
}
export function signalGapTimeout<E extends ChatEvent>(
  state: EventReducerState<E>,
  input: StreamRef & { readonly detail?: string | undefined },
) {
  fail(hasText(input.scope) && hasText(input.streamId), "Invalid gap timeout target");
  const s = getStreamState(state, input.scope, input.streamId);
  const r = s?.reconciliation;
  const already = r?.pauseScope === "stream" && r.reasons.includes("gap-timeout");
  if (!s?.bufferedEvents.length || already)
    return { state, stream: s, snapshotRefreshRequested: r?.snapshotRefreshRequested ?? false };
  const detail = input.detail ?? "Sequence gap timed out";
  const next = enterReconcile(s, state.options, "gap-timeout", {
    detail,
    exp: s.gapStartSequence,
    trig: r?.triggerEventId ?? null,
  });
  return { state: put(state, next), stream: next, snapshotRefreshRequested: true };
}
export function reconcileSnapshot<E extends ChatEvent = ChatEvent>(
  state: EventReducerState<E>,
  snap: StreamSnapshot<E>,
) {
  fail(hasText(snap.scope) && hasText(snap.streamId), "Invalid snapshot target");
  reqSeq(snap.sequence);
  if (snap.schemaVersion !== undefined) reqSchema(snap.schemaVersion);
  const s = resolve(state, snap.scope, snap.streamId);
  if (s.liveCursor !== null && snap.sequence < s.liveCursor)
    return { state, stream: s, applied: false, resumed: false };
  const evIds = snap.appliedEvents?.map((e) => e.eventId) ?? [];
  const liveSeenEventIds = uniq([...s.liveSeenEventIds, ...(snap.seenEventIds ?? []), ...evIds]);
  const knownReviewIds = snap.knownReviewIds
    ? uniq(snap.knownReviewIds.filter(hasText))
    : s.knownReviewIds;
  const next: StreamReducerState<E> = {
    ...s,
    liveCursor: snap.sequence,
    lastSchemaVersion: snap.schemaVersion ?? s.lastSchemaVersion,
    appliedEvents: snap.appliedEvents ? [...snap.appliedEvents] : s.appliedEvents,
    bufferedEvents: [],
    gapStartSequence: null,
    liveSeenEventIds,
    knownReviewIds,
    reconciliation: IDLE,
  };
  const resumed = s.reconciliation.status === "required";
  return { state: put(state, next), stream: next, applied: true, resumed };
}
export function getActionPause<E extends ChatEvent>(
  state: EventReducerState<E>,
  q: ActionPauseQuery,
) {
  const s = getStreamState(state, q.scope, q.streamId);
  const r = s?.reconciliation;
  if (!s || !isPaused(r) || !r.pausedActions.includes(q.action)) return null;
  if (r.pauseScope === "review" && (!q.reviewId || !r.pausedReviewIds.includes(q.reviewId)))
    return null;
  const { pauseScope, reasons, detail } = r;
  return {
    scope: q.scope,
    streamId: q.streamId,
    action: q.action,
    reviewId: q.reviewId ?? null,
    pauseScope,
    reasons,
    ...(detail !== undefined ? { detail } : {}),
  };
}
export type ActionPause = NonNullable<ReturnType<typeof getActionPause>>;
export const isActionPaused = <E extends ChatEvent>(
  st: EventReducerState<E>,
  q: ActionPauseQuery,
) => getActionPause(st, q) !== null;
export function listPausedReconciliations<E extends ChatEvent>(
  state: EventReducerState<E>,
  f: Partial<StreamRef> = {},
) {
  return Object.values(state.streams).flatMap((s) => {
    const r = s.reconciliation;
    if (!isPaused(r)) return [];
    if ((f.scope && s.scope !== f.scope) || (f.streamId && s.streamId !== f.streamId)) return [];
    const { status: _st, triggerEventId: _tr, pauseScope, ...rest } = r;
    return [{ scope: s.scope, streamId: s.streamId, pauseScope, ...rest }];
  });
}
export type PausedReconciliationSummary = ReturnType<typeof listPausedReconciliations>[number];
