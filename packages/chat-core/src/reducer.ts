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
type Opt = {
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
  readonly requiredSequence: number | null;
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
  readonly options: Opt;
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
const NO_BUF = { bufferedEvents: [] as readonly never[], gapStartSequence: null as N };
const CLEAR = {
  ...NO_BUF,
  reconciliation: {
    status: "idle",
    snapshotRefreshRequested: false,
    reasons: [],
    pauseScope: "none",
    pausedActions: [],
    pausedReviewIds: [],
    expectedSequence: null,
    requiredSequence: null,
    triggerEventId: null,
  } as StreamReconciliation,
};

const uniq = <T extends string>(xs: readonly T[]): readonly T[] => [...new Set(xs)];
const maxSeq = (a: N, b: N) => (a === null ? b : b === null ? a : Math.max(a, b));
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
type N = number | null;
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
    liveSeenEventIds: [],
    historicalSeenEventIds: [],
    knownReviewIds: [],
    ...CLEAR,
  };
function checkDecision(known: readonly string[], ev: ChatEvent, opt: Opt) {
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
function drainQueue<E extends ChatEvent>(base: S<E>, queue: readonly E[], opt: Opt) {
  let cur = base;
  const applied: E[] = [];
  for (const [i, ev] of queue.entries()) {
    const exp = cur.liveCursor === null ? ev.sequence : cur.liveCursor + 1;
    if (ev.sequence !== exp)
      return { stream: { ...cur, bufferedEvents: queue.slice(i), gapStartSequence: exp }, applied };
    const prob = checkDecision(cur.knownReviewIds, ev, opt);
    if (prob) {
      // Escalate stream-wide when discarding a buffered tail; drop tail to avoid fake gaps.
      const v = i + 1 < queue.length ? undefined : ev.reviewId;
      const r = queue.at(-1)?.sequence ?? ev.sequence;
      return { stream: markRec(cur, opt, prob[0], [prob[1], exp, ev.eventId, r, v]), applied };
    }
    const r = ev.reviewId;
    const reg = opt.reviewRegistrationEventTypes.includes(ev.type) && hasText(r);
    cur = {
      ...cur,
      liveCursor: ev.sequence,
      lastSchemaVersion: ev.schemaVersion,
      appliedEvents: [...cur.appliedEvents, ev],
      liveSeenEventIds: [...cur.liveSeenEventIds, ev.eventId],
      knownReviewIds: reg ? uniq([...cur.knownReviewIds, r]) : cur.knownReviewIds,
    };
    applied.push(ev);
  }
  return { stream: cur, applied };
}
type RArgs = readonly [string, N, string | null, N?, (string | undefined)?];
function markRec<E extends ChatEvent>(s: S<E>, o: Opt, rsn: ReconciliationReason, a: RArgs): S<E> {
  const [detail, exp, trig, req = null, rev] = a;
  const p = s.reconciliation;
  const stream = p.pauseScope === "stream" || !hasText(rev);
  const pauseScope = stream ? "stream" : "review";
  const pausedReviewIds = stream ? p.pausedReviewIds : uniq([...p.pausedReviewIds, rev]);
  return {
    ...s,
    reconciliation: {
      status: "required",
      snapshotRefreshRequested: true,
      reasons: uniq([...p.reasons, rsn]),
      pauseScope,
      pausedActions: o.pausedActionsOnReconcile,
      pausedReviewIds,
      expectedSequence: p.expectedSequence ?? exp,
      requiredSequence: maxSeq(p.requiredSequence, req),
      triggerEventId: p.triggerEventId ?? trig,
      detail,
    },
  };
}

export function createEventReducerState<E extends ChatEvent = ChatEvent>(
  opt: EventReducerOptions = {},
): St<E> {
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
  const clash = s.bufferedEvents.some((e) => e.sequence === seq);
  const hi = clash ? Math.max(seq, s.bufferedEvents.at(-1)?.sequence ?? seq) : seq;
  if (s.reconciliation.status === "required") {
    const r = s.reconciliation;
    const lc = s.liveCursor;
    const nextReq = lc !== null && seq <= lc ? r.requiredSequence : maxSeq(r.requiredSequence, hi);
    const baseExp = lc !== null ? lc + 1 : r.expectedSequence;
    const prevTop = maxSeq(lc, r.requiredSequence);
    const gap = r.pauseScope === "review" && prevTop !== null && seq > prevTop + 1;
    let rec = nextReq !== r.requiredSequence ? { ...r, requiredSequence: nextReq } : r;
    const esc = clash
      ? "sequence-conflict"
      : gap || (baseExp !== null && seq - baseExp > opt.maxGapSize)
        ? "persistent-gap"
        : rec.pauseScope === "review" && !hasText(rev) && isDecision(type)
          ? "unknown-decision-review"
          : null;
    if (esc) rec = { ...rec, pauseScope: "stream", reasons: uniq([...rec.reasons, esc]) };
    else if (rec.pauseScope === "review" && hasText(rev) && !rec.pausedReviewIds.includes(rev))
      rec = { ...rec, pausedReviewIds: [...rec.pausedReviewIds, rev] };
    const next = rec === r && !clash ? s : { ...s, ...(clash ? NO_BUF : {}), reconciliation: rec };
    return pack(next, "reconciliation-required");
  }
  const exp0 = s.liveCursor === null ? seq : s.liveCursor + 1;
  if (seq < exp0) return pack(s, "stale");
  if (seq > exp0) {
    if (clash || seq - exp0 > opt.maxGapSize) {
      const d = clash ? `Conflicting sequence ${seq}` : `Gap ${exp0}..${seq}`;
      const rsn = clash ? "sequence-conflict" : "persistent-gap";
      const base = clash ? { ...s, ...NO_BUF } : s;
      return pack(markRec(base, opt, rsn, [d, exp0, id, hi]), "reconciliation-required");
    }
    const bufferedEvents = sortAdd(s.bufferedEvents, event);
    return pack({ ...s, bufferedEvents, gapStartSequence: exp0 }, "buffered");
  }
  const { stream, applied } = drainQueue({ ...s, ...NO_BUF }, [event, ...s.bufferedEvents], opt);
  const st = stream.reconciliation.status === "required" ? "reconciliation-required" : "applied";
  return pack(stream, st, applied);
}
export function applyHistoricalPage<E extends ChatEvent = ChatEvent, I extends E = E>(
  st: St<E>,
  events: readonly I[],
) {
  const addedEvents: E[] = [];
  const state = events.reduce((cur, ev) => {
    const res = reduceEvent(cur, ev, { mode: "historical" });
    if (res.status !== "duplicate") addedEvents.push(ev);
    return res.state;
  }, st);
  return { state, addedEvents, duplicateCount: events.length - addedEvents.length };
}
export function signalGapTimeout<E extends ChatEvent>(
  state: St<E>,
  input: StreamRef & { readonly detail?: string | undefined },
) {
  fail(hasText(input.scope) && hasText(input.streamId), "Invalid gap timeout target");
  const s = getStreamState(state, input.scope, input.streamId);
  const r = s?.reconciliation;
  const done = r?.pauseScope === "stream" && r.reasons.includes("gap-timeout");
  if (!s?.bufferedEvents.length || done)
    return { state, stream: s, snapshotRefreshRequested: r?.snapshotRefreshRequested ?? false };
  const d = input.detail ?? "Sequence gap timed out";
  const a: RArgs = [d, s.gapStartSequence, r?.triggerEventId ?? null];
  const next = markRec(s, state.options, "gap-timeout", a);
  return { state: put(state, next), stream: next, snapshotRefreshRequested: true };
}
export function reconcileSnapshot<E extends ChatEvent = ChatEvent>(
  state: St<E>,
  snap: StreamSnapshot<E>,
) {
  const { scope, streamId, sequence: seq, schemaVersion } = snap;
  fail(hasText(scope) && hasText(streamId), "Invalid snapshot target");
  reqSeq(seq);
  if (schemaVersion !== undefined) reqSchema(schemaVersion);
  const s = resolve(state, scope, streamId);
  if (s.liveCursor !== null && seq < s.liveCursor)
    return { state, stream: s, applied: false, resumed: false };
  const evIds = snap.appliedEvents?.map((e) => e.eventId) ?? [];
  const seen = uniq([...s.liveSeenEventIds, ...(snap.seenEventIds ?? []), ...evIds]);
  const known = snap.knownReviewIds ? uniq(snap.knownReviewIds.filter(hasText)) : s.knownReviewIds;
  const base: S<E> = {
    ...s,
    liveCursor: seq,
    lastSchemaVersion: schemaVersion ?? s.lastSchemaVersion,
    appliedEvents: snap.appliedEvents ? [...snap.appliedEvents] : s.appliedEvents,
    liveSeenEventIds: seen,
    knownReviewIds: known,
    ...CLEAR,
  };
  const rem = s.bufferedEvents.filter((e) => e.sequence > seq && !seen.includes(e.eventId));
  const rec = s.reconciliation;
  const wasRec = rec.status === "required";
  let next = rem.length ? drainQueue(base, rem, state.options).stream : base;
  const curSeq = next.liveCursor ?? seq;
  const uncovered = wasRec && rec.requiredSequence !== null && curSeq < rec.requiredSequence;
  const hasGap = next.bufferedEvents.length > 0;
  const nr = next.reconciliation;
  const exp = next.gapStartSequence ?? curSeq + 1;
  if (uncovered) {
    const idle = nr.status === "idle";
    const r0 = idle ? rec : nr;
    const pauseScope: PauseScope = hasGap || rec.pauseScope === "stream" ? "stream" : r0.pauseScope;
    const detail = idle ? `Snapshot ${curSeq} < ${rec.requiredSequence}` : nr.detail;
    const requiredSequence = maxSeq(r0.requiredSequence, rec.requiredSequence);
    const expectedSequence = idle ? exp : nr.expectedSequence;
    const reconciliation = { ...r0, pauseScope, expectedSequence, requiredSequence, detail };
    next = { ...next, reconciliation };
  } else if (nr.status === "idle" && hasGap) {
    const maxBuf = next.bufferedEvents.at(-1)?.sequence ?? exp;
    if (wasRec || maxBuf - exp > state.options.maxGapSize) {
      const rsn = rec.reasons.includes("gap-timeout") ? "gap-timeout" : "persistent-gap";
      next = markRec(next, state.options, rsn, [`Gap at ${exp} after snapshot ${seq}`, exp, null]);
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
  const { scope, streamId, action, reviewId = null } = q;
  const d = detail !== undefined ? { detail } : {};
  return { scope, streamId, action, reviewId, pauseScope, reasons, ...d };
}
export type ActionPause = NonNullable<ReturnType<typeof getActionPause>>;
export const isActionPaused = <E extends ChatEvent>(st: St<E>, q: ActionPauseQuery) =>
  getActionPause(st, q) !== null;
export function listPausedReconciliations<E extends ChatEvent>(st: St<E>, f?: Partial<StreamRef>) {
  return Object.values(st.streams).flatMap((s) => {
    const r = s.reconciliation;
    if (!isPaused(r)) return [];
    if ((f?.scope && s.scope !== f.scope) || (f?.streamId && s.streamId !== f.streamId)) return [];
    const { status: _st, triggerEventId: _tr, pauseScope, ...rest } = r;
    return [{ scope: s.scope, streamId: s.streamId, pauseScope, ...rest }];
  });
}
export type PausedReconciliationSummary = ReturnType<typeof listPausedReconciliations>[number];
