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
const isDecision = (t: string) =>
  t === "decision" || t.startsWith("decision.") || t.startsWith("review.decision.");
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
type S<E extends ChatEvent = ChatEvent> = StreamReducerState<E>;
type St<E extends ChatEvent = ChatEvent> = EventReducerState<E>;
const put = <E extends ChatEvent>(st: St<E>, s: S<E>) => ({
  ...st,
  streams: { ...st.streams, [sKey(s.scope, s.streamId)]: s },
});
const sortAdd = <E extends ChatEvent>(xs: readonly E[], ev: E) =>
  [...xs, ev].sort((a, b) => a.sequence - b.sequence);
const resolve = <E extends ChatEvent>(st: St<E>, scope: string, streamId: string): S<E> =>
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
  if (!isDecision(t)) return null;
  if (opt.supportedDecisionSchemaVersions?.includes(sv) === false)
    return ["unknown-decision-schema", `Unsupported schemaVersion "${String(sv)}"`] as const;
  if (!opt.knownDecisionEventTypes.includes(t))
    return ["unknown-decision-event", `Unknown decision type "${t}"`] as const;
  if (!hasText(rev)) return ["unknown-decision-review", `Missing reviewId on "${t}"`] as const;
  if (!opt.reviewRegistrationEventTypes.includes(t) && !known.includes(rev))
    return ["unknown-decision-review", `Unknown reviewId "${rev}"`] as const;
  return null;
}
function drainQueue<E extends ChatEvent>(base: S<E>, queue: readonly E[], opt: ResolvedOptions) {
  let cur = base;
  const applied: E[] = [];
  for (const [i, ev] of queue.entries()) {
    const exp = cur.liveCursor === null ? ev.sequence : cur.liveCursor + 1;
    if (ev.sequence !== exp)
      return { stream: { ...cur, bufferedEvents: queue.slice(i), gapStartSequence: exp }, applied };
    const prob = checkDecision(cur.knownReviewIds, ev, opt);
    if (prob) {
      // Escalate stream-wide when discarding a buffered tail; drop tail to avoid fake gaps.
      const rev = i + 1 < queue.length ? undefined : ev.reviewId;
      const meta = { detail: prob[1], exp, trig: ev.eventId, rev };
      return { stream: enterReconcile(cur, opt, prob[0], meta), applied };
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
  return { stream: cur, applied };
}
function enterReconcile<E extends ChatEvent>(
  s: S<E>,
  opt: ResolvedOptions,
  reason: ReconciliationReason,
  meta: { detail: string; exp: number | null; trig: string | null; rev?: string | undefined },
): S<E> {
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
export function getStreamState<E extends ChatEvent>(st: St<E>, scope: string, id: string) {
  const k = sKey(scope, id);
  return Object.hasOwn(st.streams, k) ? st.streams[k] : undefined;
}
export function reduceEvent<E extends ChatEvent = ChatEvent, I extends E = E>(
  state: St<E>,
  event: I,
  options: { readonly mode?: EventDeliveryMode | undefined } = {},
) {
  const { scope, streamId, sequence: seq, eventId: id, type, reviewId: rev, schemaVersion } = event;
  reqSchema(schemaVersion);
  reqSeq(seq);
  fail(hasText(scope) && hasText(streamId) && hasText(id) && hasText(type), "Invalid event");
  const s = resolve(state, scope, streamId);
  const opt = state.options;
  const pack = (st: S<E>, status: EventReduceStatus, applied: readonly E[] = []) => ({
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
    const historicalEvents = sortAdd(s.historicalEvents, event);
    const historicalSeenEventIds = [...s.historicalSeenEventIds, id];
    return pack({ ...s, historicalEvents, historicalSeenEventIds }, "historical");
  }
  if (inLive || s.reconciliation.triggerEventId === id) return pack(s, "duplicate");
  if (s.reconciliation.status === "required") {
    const r = s.reconciliation;
    let rec = r;
    if (r.pauseScope === "review") {
      if (hasText(rev) && !r.pausedReviewIds.includes(rev))
        rec = { ...r, pausedReviewIds: [...r.pausedReviewIds, rev] };
      else if (!hasText(rev) && isDecision(type)) {
        const reasons = uniq([...r.reasons, "unknown-decision-review"]);
        rec = { ...r, pauseScope: "stream", reasons };
      }
    }
    return pack(rec === r ? s : { ...s, reconciliation: rec }, "reconciliation-required");
  }
  const exp0 = s.liveCursor === null ? seq : s.liveCursor + 1;
  if (seq < exp0) return pack(s, "stale");
  if (seq > exp0) {
    const clash = s.bufferedEvents.some((e) => e.sequence === seq);
    if (clash || seq - exp0 > opt.maxGapSize) {
      const detail = clash ? `Conflicting sequence ${seq}` : `Gap ${exp0}..${seq}`;
      const reason = clash ? "sequence-conflict" : "persistent-gap";
      const next = enterReconcile(s, opt, reason, { detail, exp: exp0, trig: id });
      return pack(next, "reconciliation-required");
    }
    const bufferedEvents = sortAdd(s.bufferedEvents, event);
    return pack({ ...s, bufferedEvents, gapStartSequence: exp0 }, "buffered");
  }
  const base: StreamReducerState<E> = { ...s, bufferedEvents: [], gapStartSequence: null };
  const { stream, applied } = drainQueue(base, [event, ...s.bufferedEvents], opt);
  const status =
    stream.reconciliation.status === "required" ? "reconciliation-required" : "applied";
  return pack(stream, status, applied);
}
export function applyHistoricalPage<E extends ChatEvent = ChatEvent, I extends E = E>(
  st: St<E>,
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
  state: St<E>,
  input: StreamRef & { readonly detail?: string | undefined },
) {
  fail(hasText(input.scope) && hasText(input.streamId), "Invalid gap timeout target");
  const s = getStreamState(state, input.scope, input.streamId);
  const r = s?.reconciliation;
  const already = r?.pauseScope === "stream" && r.reasons.includes("gap-timeout");
  if (!s?.bufferedEvents.length || already)
    return { state, stream: s, snapshotRefreshRequested: r?.snapshotRefreshRequested ?? false };
  const detail = input.detail ?? "Sequence gap timed out";
  const meta = { detail, exp: s.gapStartSequence, trig: r?.triggerEventId ?? null };
  const next = enterReconcile(s, state.options, "gap-timeout", meta);
  return { state: put(state, next), stream: next, snapshotRefreshRequested: true };
}
export function reconcileSnapshot<E extends ChatEvent = ChatEvent>(
  state: St<E>,
  snap: StreamSnapshot<E>,
) {
  fail(hasText(snap.scope) && hasText(snap.streamId), "Invalid snapshot target");
  reqSeq(snap.sequence);
  if (snap.schemaVersion !== undefined) reqSchema(snap.schemaVersion);
  const s = resolve(state, snap.scope, snap.streamId);
  if (s.liveCursor !== null && snap.sequence < s.liveCursor)
    return { state, stream: s, applied: false, resumed: false };
  const evIds = snap.appliedEvents?.map((e) => e.eventId) ?? [];
  const seen = uniq([...s.liveSeenEventIds, ...(snap.seenEventIds ?? []), ...evIds]);
  const known = snap.knownReviewIds ? uniq(snap.knownReviewIds.filter(hasText)) : s.knownReviewIds;
  const base: S<E> = {
    ...s,
    liveCursor: snap.sequence,
    lastSchemaVersion: snap.schemaVersion ?? s.lastSchemaVersion,
    appliedEvents: snap.appliedEvents ? [...snap.appliedEvents] : s.appliedEvents,
    bufferedEvents: [],
    gapStartSequence: null,
    liveSeenEventIds: seen,
    knownReviewIds: known,
    reconciliation: IDLE,
  };
  const rem = s.bufferedEvents.filter(
    (e) => e.sequence > snap.sequence && !seen.includes(e.eventId),
  );
  const rec = s.reconciliation;
  const wasRec = rec.status === "required";
  let next = rem.length ? drainQueue(base, rem, state.options).stream : base;
  if (next.reconciliation.status === "idle" && next.bufferedEvents.length > 0) {
    const exp = next.gapStartSequence ?? snap.sequence + 1;
    const maxSeq = next.bufferedEvents.at(-1)?.sequence ?? exp;
    if (wasRec || maxSeq - exp > state.options.maxGapSize) {
      const reason = rec.reasons.includes("gap-timeout") ? "gap-timeout" : "persistent-gap";
      const detail = `Gap remains at sequence ${exp} after snapshot ${snap.sequence}`;
      next = enterReconcile(next, state.options, reason, { detail, exp, trig: null });
    }
  }
  const resumed = wasRec && next.reconciliation.status === "idle";
  return { state: put(state, next), stream: next, applied: true, resumed };
}
export function getActionPause<E extends ChatEvent>(state: St<E>, q: ActionPauseQuery) {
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
export const isActionPaused = <E extends ChatEvent>(st: St<E>, q: ActionPauseQuery) =>
  getActionPause(st, q) !== null;
export function listPausedReconciliations<E extends ChatEvent>(
  state: St<E>,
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
