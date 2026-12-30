import { describe, expect, test } from "bun:test";
import {
  applyHistoricalPage,
  type ChatEvent,
  createEventReducerState,
  getActionPause,
  getStreamState,
  isActionPaused,
  listPausedReconciliations,
  reconcileSnapshot,
  reduceEvent,
  signalGapTimeout,
} from "./reducer";

function makeEvent(
  overrides: Partial<ChatEvent> & Record<string, unknown> = {},
): ChatEvent & Record<string, unknown> {
  return {
    schemaVersion: 1,
    scope: "ws-1",
    streamId: "stream-1",
    sequence: 1,
    eventId: "ev-1",
    type: "message.appended",
    ...overrides,
  };
}

describe("event reducer", () => {
  test("deduplicates by (scope, streamId, eventId) without colliding across scopes or streams", () => {
    let state = createEventReducerState();
    const first = makeEvent({
      scope: "ws-1",
      streamId: "stream-1",
      sequence: 1,
      eventId: "shared-id",
    });

    const applied = reduceEvent(state, first);
    expect(applied.status).toBe("applied");
    expect(applied.appliedEvents).toEqual([first]);
    expect(applied.stream.liveCursor).toBe(1);
    state = applied.state;

    // Exact replay is a deterministic no-op preserving state identity.
    const replay = reduceEvent(state, first);
    expect(replay.status).toBe("duplicate");
    expect(replay.state).toBe(state);
    expect(replay.appliedEvents).toEqual([]);
    expect(replay.stream.liveCursor).toBe(1);

    // Same eventId in a different scope is not treated as a duplicate.
    const otherScope = makeEvent({
      scope: "ws-2",
      streamId: "stream-1",
      sequence: 1,
      eventId: "shared-id",
    });
    const otherScopeResult = reduceEvent(state, otherScope);
    expect(otherScopeResult.status).toBe("applied");
    expect(otherScopeResult.stream.liveCursor).toBe(1);
    state = otherScopeResult.state;

    // Same eventId in a different stream within the same scope is not treated as a duplicate.
    const otherStream = makeEvent({
      scope: "ws-1",
      streamId: "stream-2",
      sequence: 1,
      eventId: "shared-id",
    });
    const otherStreamResult = reduceEvent(state, otherStream);
    expect(otherStreamResult.status).toBe("applied");
    expect(otherStreamResult.stream.liveCursor).toBe(1);
    state = otherStreamResult.state;

    // Delimiter-like scope/streamId combinations must not collide.
    const colonA = reduceEvent(
      state,
      makeEvent({ scope: "a:b", streamId: "c", sequence: 1, eventId: "e-col" }),
    );
    const colonB = reduceEvent(
      colonA.state,
      makeEvent({ scope: "a", streamId: "b:c", sequence: 1, eventId: "e-col" }),
    );
    expect(colonA.status).toBe("applied");
    expect(colonB.status).toBe("applied");
  });

  test("buffers short sequence gaps, deduplicates buffered replays, and drains in exact order", () => {
    let state = createEventReducerState({ maxGapSize: 3 });

    const ev1 = makeEvent({ sequence: 1, eventId: "ev-1" });
    const ev2 = makeEvent({ sequence: 2, eventId: "ev-2" });
    const ev3 = makeEvent({ sequence: 3, eventId: "ev-3" });
    const ev4 = makeEvent({ sequence: 4, eventId: "ev-4" });

    state = reduceEvent(state, ev1).state;

    // Arrive out of order: 4 then 3 (missing 2).
    const r4 = reduceEvent(state, ev4);
    expect(r4.status).toBe("buffered");
    expect(r4.appliedEvents).toEqual([]);
    expect(r4.stream.liveCursor).toBe(1);
    expect(r4.stream.gapStartSequence).toBe(2);
    expect(r4.stream.bufferedEvents).toEqual([ev4]);
    state = r4.state;

    // Replay of already-buffered event is a deterministic no-op.
    const r4Dup = reduceEvent(state, ev4);
    expect(r4Dup.status).toBe("duplicate");
    expect(r4Dup.state).toBe(state);

    const r3 = reduceEvent(state, ev3);
    expect(r3.status).toBe("buffered");
    expect(r3.stream.bufferedEvents).toEqual([ev3, ev4]);
    state = r3.state;

    // Missing sequence 2 arrives and drains 2, 3, 4 in exact order.
    const r2 = reduceEvent(state, ev2);
    expect(r2.status).toBe("applied");
    expect(r2.appliedEvents).toEqual([ev2, ev3, ev4]);
    expect(r2.stream.liveCursor).toBe(4);
    expect(r2.stream.gapStartSequence).toBeNull();
    expect(r2.stream.bufferedEvents).toEqual([]);
    expect(r2.stream.appliedEvents).toEqual([ev1, ev2, ev3, ev4]);
    state = r2.state;

    // Stale live sequence behind liveCursor with a new eventId never regresses cursor.
    const stale = reduceEvent(state, makeEvent({ sequence: 2, eventId: "ev-2-late" }));
    expect(stale.status).toBe("stale");
    expect(stale.stream.liveCursor).toBe(4);
  });

  test("handles partial gap fill and triggers reconciliation on sequence conflict in buffer", () => {
    let state = createEventReducerState({ maxGapSize: 3 });
    state = reduceEvent(state, makeEvent({ sequence: 1, eventId: "e1" })).state;
    state = reduceEvent(state, makeEvent({ sequence: 4, eventId: "e4" })).state;

    const r2 = reduceEvent(state, makeEvent({ sequence: 2, eventId: "e2" }));
    expect(r2.status).toBe("applied");
    expect(r2.stream.liveCursor).toBe(2);
    expect(r2.stream.gapStartSequence).toBe(3);
    expect(r2.stream.bufferedEvents.map((e) => e.sequence)).toEqual([4]);
    state = r2.state;

    // Conflicting eventId at an already-buffered sequence requests snapshot refresh.
    const conflict = reduceEvent(state, makeEvent({ sequence: 4, eventId: "e4-different" }));
    expect(conflict.status).toBe("reconciliation-required");
    expect(conflict.snapshotRefreshRequested).toBe(true);
    expect(conflict.reconciliationReasons).toContain("sequence-conflict");
  });

  test("requests snapshot refresh and pauses stream actions on persistent gap and gap timeout", () => {
    let state = createEventReducerState({ maxGapSize: 2 });
    state = reduceEvent(state, makeEvent({ sequence: 1, eventId: "e1" })).state;

    // Sequence 5 leaves 3 missing sequences (2, 3, 4) > maxGapSize(2).
    const persistent = reduceEvent(state, makeEvent({ sequence: 5, eventId: "e5" }));
    expect(persistent.status).toBe("reconciliation-required");
    expect(persistent.snapshotRefreshRequested).toBe(true);
    expect(persistent.reconciliationReasons).toEqual(["persistent-gap"]);
    expect(persistent.stream.liveCursor).toBe(1);
    expect(
      isActionPaused(persistent.state, {
        scope: "ws-1",
        streamId: "stream-1",
        reviewId: "rev-1",
        action: "approve",
      }),
    ).toBe(true);
    expect(
      isActionPaused(persistent.state, {
        scope: "ws-1",
        streamId: "stream-1",
        reviewId: "rev-1",
        action: "compare",
      }),
    ).toBe(false);
    expect(
      isActionPaused(persistent.state, {
        scope: "ws-2",
        streamId: "stream-1",
        reviewId: "rev-1",
        action: "approve",
      }),
    ).toBe(false);

    // Separate stream enters reconciliation via explicit gap timeout signal.
    let s2 = createEventReducerState({ maxGapSize: 3 });
    s2 = reduceEvent(s2, makeEvent({ streamId: "stream-2", sequence: 1, eventId: "s2-1" })).state;
    // No active gap: timeout signal is a no-op.
    const noGap = signalGapTimeout(s2, { scope: "ws-1", streamId: "stream-2" });
    expect(noGap.state).toBe(s2);
    expect(noGap.snapshotRefreshRequested).toBe(false);

    s2 = reduceEvent(s2, makeEvent({ streamId: "stream-2", sequence: 3, eventId: "s2-3" })).state;
    const timedOut = signalGapTimeout(s2, {
      scope: "ws-1",
      streamId: "stream-2",
      detail: "Gap stalled waiting for sequence 2",
    });
    expect(timedOut.snapshotRefreshRequested).toBe(true);
    expect(timedOut.stream?.reconciliation.reasons).toEqual(["gap-timeout"]);
    const pause = getActionPause(timedOut.state, {
      scope: "ws-1",
      streamId: "stream-2",
      action: "apply",
    });
    expect(pause).toMatchObject({
      scope: "ws-1",
      streamId: "stream-2",
      action: "apply",
      pauseScope: "stream",
      reasons: ["gap-timeout"],
      detail: "Gap stalled waiting for sequence 2",
    });
  });

  test("requests reconciliation on unknown decision events, unknown reviewIds, and unknown decision schemas", () => {
    let state = createEventReducerState({
      supportedDecisionSchemaVersions: [1, "v1"],
    });

    // Out-of-order review creation (seq 1) + decision approval (seq 2) succeeds once gap fills.
    const r0 = reduceEvent(state, makeEvent({ sequence: 0, eventId: "e0" }));
    state = r0.state;
    const r2Buffered = reduceEvent(
      state,
      makeEvent({ sequence: 2, eventId: "e2", type: "decision.approved", reviewId: "rev-1" }),
    );
    expect(r2Buffered.status).toBe("buffered");
    state = r2Buffered.state;

    const r1Create = reduceEvent(
      state,
      makeEvent({ sequence: 1, eventId: "e1", type: "review.created", reviewId: "rev-1" }),
    );
    expect(r1Create.status).toBe("applied");
    expect(r1Create.appliedEvents).toHaveLength(2);
    expect(r1Create.stream.liveCursor).toBe(2);
    state = r1Create.state;

    // Decision event referencing an unknown reviewId enters reconciliation and pauses that review.
    const unknownReview = reduceEvent(
      state,
      makeEvent({ sequence: 3, eventId: "e3", type: "decision.approved", reviewId: "rev-unknown" }),
    );
    expect(unknownReview.status).toBe("reconciliation-required");
    expect(unknownReview.snapshotRefreshRequested).toBe(true);
    expect(unknownReview.reconciliationReasons).toEqual(["unknown-decision-review"]);
    expect(unknownReview.stream.liveCursor).toBe(2);
    expect(
      isActionPaused(unknownReview.state, {
        scope: "ws-1",
        streamId: "stream-1",
        reviewId: "rev-unknown",
        action: "approve",
      }),
    ).toBe(true);
    expect(
      isActionPaused(unknownReview.state, {
        scope: "ws-1",
        streamId: "stream-1",
        reviewId: "rev-1",
        action: "approve",
      }),
    ).toBe(false);

    // Unknown decision event without a sequence gap must not falsely escalate via signalGapTimeout.
    const noGapTimeout = signalGapTimeout(unknownReview.state, {
      scope: "ws-1",
      streamId: "stream-1",
    });
    expect(noGapTimeout.stream?.reconciliation.reasons).toEqual(["unknown-decision-review"]);
    expect(noGapTimeout.stream?.reconciliation.pauseScope).toBe("review");

    // Subsequent live event for another review while reconciling is withheld and pauses that review.
    const withheld = reduceEvent(
      unknownReview.state,
      makeEvent({ sequence: 4, eventId: "e4-held", type: "decision.approved", reviewId: "rev-1" }),
    );
    expect(withheld.status).toBe("reconciliation-required");
    expect(withheld.stream.liveCursor).toBe(2);
    expect(
      isActionPaused(withheld.state, {
        scope: "ws-1",
        streamId: "stream-1",
        reviewId: "rev-1",
        action: "approve",
      }),
    ).toBe(true);

    // Unidentified decision event during review-scoped reconciliation escalates to stream-wide pause.
    const escalated = reduceEvent(
      unknownReview.state,
      makeEvent({ sequence: 4, eventId: "e4-noid", type: "decision.applied" }),
    );
    expect(escalated.status).toBe("reconciliation-required");
    expect(escalated.stream.reconciliation.pauseScope).toBe("stream");
    expect(
      isActionPaused(escalated.state, {
        scope: "ws-1",
        streamId: "stream-1",
        reviewId: "rev-1",
        action: "approve",
      }),
    ).toBe(true);

    // Unknown decision event without reviewId pauses the entire stream.
    const noReviewId = reduceEvent(
      state,
      makeEvent({ sequence: 3, eventId: "e3-norev", type: "decision.auto_escalated" }),
    );
    expect(noReviewId.stream.reconciliation.pauseScope).toBe("stream");

    // Unknown decision event type triggers reconciliation.
    const unknownType = reduceEvent(
      state,
      makeEvent({
        sequence: 3,
        eventId: "e3-type",
        type: "decision.auto_escalated",
        reviewId: "rev-1",
      }),
    );
    expect(unknownType.status).toBe("reconciliation-required");
    expect(unknownType.reconciliationReasons).toEqual(["unknown-decision-event"]);
    expect(listPausedReconciliations(unknownType.state, { scope: "ws-1" })).toEqual([
      expect.objectContaining({
        scope: "ws-1",
        streamId: "stream-1",
        pauseScope: "review",
        pausedReviewIds: ["rev-1"],
        reasons: ["unknown-decision-event"],
        snapshotRefreshRequested: true,
      }),
    ]);

    // Unsupported decision schemaVersion triggers reconciliation.
    const unknownSchema = reduceEvent(
      state,
      makeEvent({
        schemaVersion: "v2",
        sequence: 3,
        eventId: "e3-schema",
        type: "decision.approved",
        reviewId: "rev-1",
      }),
    );
    expect(unknownSchema.status).toBe("reconciliation-required");
    expect(unknownSchema.reconciliationReasons).toEqual(["unknown-decision-schema"]);

    // Unknown decision event discovered while draining buffered events stops draining at that event.
    let drainState = createEventReducerState();
    drainState = reduceEvent(drainState, makeEvent({ sequence: 1, eventId: "d1" })).state;
    drainState = reduceEvent(
      drainState,
      makeEvent({ sequence: 3, eventId: "d3", type: "decision.future_state", reviewId: "rev-9" }),
    ).state;
    const drainResult = reduceEvent(drainState, makeEvent({ sequence: 2, eventId: "d2" }));
    expect(drainResult.status).toBe("reconciliation-required");
    expect(drainResult.appliedEvents.map((e) => e.eventId)).toEqual(["d2"]);
    expect(drainResult.stream.liveCursor).toBe(2);
    expect(drainResult.reconciliationReasons).toEqual(["unknown-decision-event"]);

    // Discarding a buffered tail after an unknown decision pauses reviews affected by the tail.
    let tailState = createEventReducerState({ maxGapSize: 3 });
    tailState = reduceEvent(
      tailState,
      makeEvent({ sequence: 1, eventId: "t1", type: "review.created", reviewId: "rev-a" }),
    ).state;
    tailState = reduceEvent(
      tailState,
      makeEvent({ sequence: 2, eventId: "t2", type: "review.created", reviewId: "rev-b" }),
    ).state;
    tailState = reduceEvent(
      tailState,
      makeEvent({ sequence: 4, eventId: "t4", type: "decision.future_state", reviewId: "rev-a" }),
    ).state;
    tailState = reduceEvent(
      tailState,
      makeEvent({ sequence: 5, eventId: "t5", type: "decision.applied", reviewId: "rev-b" }),
    ).state;
    const tailRes = reduceEvent(tailState, makeEvent({ sequence: 3, eventId: "t3" }));
    expect(tailRes.status).toBe("reconciliation-required");
    expect(tailRes.appliedEvents.map((e) => e.eventId)).toEqual(["t3"]);
    expect(tailRes.stream.liveCursor).toBe(3);
    expect(tailRes.stream.reconciliation.pauseScope).toBe("stream");
    expect(
      isActionPaused(tailRes.state, {
        scope: "ws-1",
        streamId: "stream-1",
        reviewId: "rev-b",
        action: "approve",
      }),
    ).toBe(true);
  });

  test("preserves and drains buffered events beyond snapshot sequence during reconciliation", () => {
    // 1. Snapshot at seq 2 with buffered seq 4 preserves seq 4 and keeps reconciliation active until gap closes.
    let st = createEventReducerState({ maxGapSize: 3 });
    st = reduceEvent(st, makeEvent({ sequence: 1, eventId: "s1" })).state;
    const ev4 = makeEvent({ sequence: 4, eventId: "s4" });
    st = reduceEvent(st, ev4).state;
    st = signalGapTimeout(st, { scope: "ws-1", streamId: "stream-1" }).state;

    const partial = reconcileSnapshot(st, {
      scope: "ws-1",
      streamId: "stream-1",
      sequence: 2,
    });
    expect(partial.applied).toBe(true);
    expect(partial.resumed).toBe(false);
    expect(partial.stream.liveCursor).toBe(2);
    expect(partial.stream.bufferedEvents).toEqual([ev4]);
    expect(partial.stream.gapStartSequence).toBe(3);
    expect(partial.stream.reconciliation.status).toBe("required");
    expect(
      isActionPaused(partial.state, { scope: "ws-1", streamId: "stream-1", action: "approve" }),
    ).toBe(true);

    // Follow-up snapshot at seq 3 drains preserved seq 4 and resumes actions cleanly.
    const bridged = reconcileSnapshot(partial.state, {
      scope: "ws-1",
      streamId: "stream-1",
      sequence: 3,
    });
    expect(bridged.applied).toBe(true);
    expect(bridged.resumed).toBe(true);
    expect(bridged.stream.liveCursor).toBe(4);
    expect(bridged.stream.bufferedEvents).toEqual([]);
    expect(bridged.stream.gapStartSequence).toBeNull();
    expect(bridged.stream.appliedEvents.map((e) => e.eventId)).toEqual(["s1", "s4"]);
    expect(
      isActionPaused(bridged.state, { scope: "ws-1", streamId: "stream-1", action: "approve" }),
    ).toBe(false);

    // 2. Snapshot draining into an unknown buffered decision keeps reconciliation active for that decision.
    let unk = createEventReducerState({ maxGapSize: 3 });
    unk = reduceEvent(unk, makeEvent({ sequence: 1, eventId: "u1" })).state;
    unk = reduceEvent(
      unk,
      makeEvent({ sequence: 3, eventId: "u3", type: "decision.future_state", reviewId: "rev-u" }),
    ).state;
    unk = signalGapTimeout(unk, { scope: "ws-1", streamId: "stream-1" }).state;
    const unkSnap = reconcileSnapshot(unk, { scope: "ws-1", streamId: "stream-1", sequence: 2 });
    expect(unkSnap.applied).toBe(true);
    expect(unkSnap.resumed).toBe(false);
    expect(unkSnap.stream.liveCursor).toBe(2);
    expect(unkSnap.stream.reconciliation.reasons).toContain("unknown-decision-event");
    expect(
      isActionPaused(unkSnap.state, {
        scope: "ws-1",
        streamId: "stream-1",
        reviewId: "rev-u",
        action: "approve",
      }),
    ).toBe(true);
  });

  test("requires snapshots to cover discarded and withheld event sequences before resuming", () => {
    // 1. Persistent-gap unbuffered event (seq 10) is not covered by snapshot at seq 2.
    let st = createEventReducerState({ maxGapSize: 1 });
    st = reduceEvent(st, makeEvent({ sequence: 1, eventId: "p1" })).state;
    const gapped = reduceEvent(
      st,
      makeEvent({ sequence: 10, eventId: "p10", type: "decision.applied", reviewId: "rev-1" }),
    );
    expect(gapped.status).toBe("reconciliation-required");
    expect(gapped.stream.reconciliation.requiredSequence).toBe(10);

    const tooEarly = reconcileSnapshot(gapped.state, {
      scope: "ws-1",
      streamId: "stream-1",
      sequence: 2,
    });
    expect(tooEarly.applied).toBe(true);
    expect(tooEarly.resumed).toBe(false);
    expect(tooEarly.stream.liveCursor).toBe(2);
    expect(tooEarly.stream.reconciliation.status).toBe("required");
    expect(tooEarly.stream.reconciliation.requiredSequence).toBe(10);
    expect(
      isActionPaused(tooEarly.state, { scope: "ws-1", streamId: "stream-1", action: "approve" }),
    ).toBe(true);

    const covered = reconcileSnapshot(tooEarly.state, {
      scope: "ws-1",
      streamId: "stream-1",
      sequence: 10,
    });
    expect(covered.applied).toBe(true);
    expect(covered.resumed).toBe(true);
    expect(covered.stream.reconciliation.status).toBe("idle");
    expect(
      isActionPaused(covered.state, { scope: "ws-1", streamId: "stream-1", action: "approve" }),
    ).toBe(false);

    // 2. Withheld event arriving while reconciliation is active raises requiredSequence.
    let held = createEventReducerState({ maxGapSize: 3 });
    held = reduceEvent(held, makeEvent({ sequence: 1, eventId: "w1" })).state;
    held = reduceEvent(held, makeEvent({ sequence: 4, eventId: "w4" })).state;
    held = signalGapTimeout(held, { scope: "ws-1", streamId: "stream-1" }).state;
    const w7 = reduceEvent(held, makeEvent({ sequence: 7, eventId: "w7" }));
    expect(w7.status).toBe("reconciliation-required");
    expect(w7.stream.reconciliation.requiredSequence).toBe(7);

    const snap4 = reconcileSnapshot(w7.state, {
      scope: "ws-1",
      streamId: "stream-1",
      sequence: 4,
    });
    expect(snap4.resumed).toBe(false);
    expect(snap4.stream.reconciliation.status).toBe("required");
    expect(snap4.stream.reconciliation.requiredSequence).toBe(7);
    expect(
      isActionPaused(snap4.state, { scope: "ws-1", streamId: "stream-1", action: "approve" }),
    ).toBe(true);

    const snap7 = reconcileSnapshot(snap4.state, {
      scope: "ws-1",
      streamId: "stream-1",
      sequence: 7,
    });
    expect(snap7.resumed).toBe(true);
    expect(snap7.stream.reconciliation.status).toBe("idle");

    // 3. Discarded buffered tail during unknown-decision quarantine requires snapshot >= tail max.
    let tail = createEventReducerState({ maxGapSize: 3 });
    tail = reduceEvent(tail, makeEvent({ sequence: 1, eventId: "dt1" })).state;
    tail = reduceEvent(
      tail,
      makeEvent({ sequence: 3, eventId: "dt3", type: "decision.future_state", reviewId: "rev-a" }),
    ).state;
    tail = reduceEvent(tail, makeEvent({ sequence: 4, eventId: "dt4" })).state;
    const drained = reduceEvent(tail, makeEvent({ sequence: 2, eventId: "dt2" }));
    expect(drained.stream.reconciliation.requiredSequence).toBe(4);
    const snap3 = reconcileSnapshot(drained.state, {
      scope: "ws-1",
      streamId: "stream-1",
      sequence: 3,
    });
    expect(snap3.resumed).toBe(false);
    expect(snap3.stream.reconciliation.status).toBe("required");
    const snap4Tail = reconcileSnapshot(snap3.state, {
      scope: "ws-1",
      streamId: "stream-1",
      sequence: 4,
    });
    expect(snap4Tail.resumed).toBe(true);
  });

  test("quarantines conflicted buffered sequences and escalates persistent gaps during review reconciliation", () => {
    // 1. Conflicting buffered sequence drops ambiguous buffer so snapshot at seq 3 cannot drain it.
    let cf = createEventReducerState({ maxGapSize: 3 });
    cf = reduceEvent(
      cf,
      makeEvent({ sequence: 1, eventId: "c1", type: "review.created", reviewId: "rev-1" }),
    ).state;
    cf = reduceEvent(
      cf,
      makeEvent({
        sequence: 4,
        eventId: "c4-approve",
        type: "decision.approved",
        reviewId: "rev-1",
      }),
    ).state;
    const conflict = reduceEvent(
      cf,
      makeEvent({
        sequence: 4,
        eventId: "c4-reject",
        type: "decision.rejected",
        reviewId: "rev-1",
      }),
    );
    expect(conflict.status).toBe("reconciliation-required");
    expect(conflict.reconciliationReasons).toContain("sequence-conflict");
    expect(conflict.stream.bufferedEvents).toEqual([]);
    expect(conflict.stream.reconciliation.requiredSequence).toBe(4);

    const snap3 = reconcileSnapshot(conflict.state, {
      scope: "ws-1",
      streamId: "stream-1",
      sequence: 3,
      knownReviewIds: ["rev-1"],
    });
    expect(snap3.resumed).toBe(false);
    expect(snap3.stream.liveCursor).toBe(3);
    expect(snap3.stream.appliedEvents.map((e) => e.eventId)).not.toContain("c4-approve");
    expect(
      isActionPaused(snap3.state, { scope: "ws-1", streamId: "stream-1", action: "approve" }),
    ).toBe(true);

    const snap4 = reconcileSnapshot(snap3.state, {
      scope: "ws-1",
      streamId: "stream-1",
      sequence: 4,
      knownReviewIds: ["rev-1"],
    });
    expect(snap4.resumed).toBe(true);
    expect(
      isActionPaused(snap4.state, { scope: "ws-1", streamId: "stream-1", action: "approve" }),
    ).toBe(false);

    // 1b. Sequence conflict arriving while already reconciling also drops ambiguous buffer.
    let activeCf = createEventReducerState({ maxGapSize: 3 });
    activeCf = reduceEvent(activeCf, makeEvent({ sequence: 1, eventId: "ac1" })).state;
    activeCf = reduceEvent(activeCf, makeEvent({ sequence: 4, eventId: "ac4-a" })).state;
    activeCf = signalGapTimeout(activeCf, { scope: "ws-1", streamId: "stream-1" }).state;
    const activeClash = reduceEvent(activeCf, makeEvent({ sequence: 4, eventId: "ac4-b" }));
    expect(activeClash.stream.bufferedEvents).toEqual([]);
    expect(activeClash.reconciliationReasons).toContain("sequence-conflict");
    expect(
      reconcileSnapshot(activeClash.state, { scope: "ws-1", streamId: "stream-1", sequence: 3 })
        .resumed,
    ).toBe(false);

    // 2. Persistent gap arriving during review-scoped reconciliation escalates to stream-wide pause.
    let pg = createEventReducerState({ maxGapSize: 1 });
    pg = reduceEvent(
      pg,
      makeEvent({ sequence: 1, eventId: "pg1", type: "review.created", reviewId: "rev-a" }),
    ).state;
    pg = reduceEvent(
      pg,
      makeEvent({ sequence: 2, eventId: "pg2", type: "review.created", reviewId: "rev-b" }),
    ).state;
    pg = reduceEvent(
      pg,
      makeEvent({ sequence: 3, eventId: "pg3", type: "review.created", reviewId: "rev-c" }),
    ).state;
    const revPause = reduceEvent(
      pg,
      makeEvent({ sequence: 4, eventId: "pg4", type: "decision.future_state", reviewId: "rev-a" }),
    );
    expect(revPause.stream.reconciliation.pauseScope).toBe("review");
    expect(
      isActionPaused(revPause.state, {
        scope: "ws-1",
        streamId: "stream-1",
        reviewId: "rev-c",
        action: "approve",
      }),
    ).toBe(false);

    const jumped = reduceEvent(
      revPause.state,
      makeEvent({ sequence: 10, eventId: "pg10", type: "decision.approved", reviewId: "rev-b" }),
    );
    expect(jumped.status).toBe("reconciliation-required");
    expect(jumped.stream.reconciliation.pauseScope).toBe("stream");
    expect(jumped.reconciliationReasons).toContain("persistent-gap");
    expect(jumped.stream.reconciliation.requiredSequence).toBe(10);
    expect(
      isActionPaused(jumped.state, {
        scope: "ws-1",
        streamId: "stream-1",
        reviewId: "rev-c",
        action: "approve",
      }),
    ).toBe(true);
  });

  test("escalates short sequence gaps during review-scoped reconciliation to stream-wide pause", () => {
    let st = createEventReducerState({ maxGapSize: 4 });
    st = reduceEvent(
      st,
      makeEvent({ sequence: 1, eventId: "sg1", type: "review.created", reviewId: "rev-a" }),
    ).state;
    st = reduceEvent(
      st,
      makeEvent({ sequence: 2, eventId: "sg2", type: "review.created", reviewId: "rev-b" }),
    ).state;
    st = reduceEvent(
      st,
      makeEvent({ sequence: 3, eventId: "sg3", type: "review.created", reviewId: "rev-c" }),
    ).state;

    const revPause = reduceEvent(
      st,
      makeEvent({ sequence: 4, eventId: "sg4", type: "decision.future_state", reviewId: "rev-a" }),
    );
    expect(revPause.stream.reconciliation.pauseScope).toBe("review");
    expect(
      isActionPaused(revPause.state, {
        scope: "ws-1",
        streamId: "stream-1",
        reviewId: "rev-c",
        action: "approve",
      }),
    ).toBe(false);

    // Skipping seq 5 within maxGapSize (seq 6 arrives for rev-b) must escalate to stream-wide pause.
    const shortGap = reduceEvent(
      revPause.state,
      makeEvent({ sequence: 6, eventId: "sg6", type: "decision.approved", reviewId: "rev-b" }),
    );
    expect(shortGap.status).toBe("reconciliation-required");
    expect(shortGap.stream.reconciliation.pauseScope).toBe("stream");
    expect(shortGap.reconciliationReasons).toContain("persistent-gap");
    expect(shortGap.stream.reconciliation.requiredSequence).toBe(6);
    expect(
      isActionPaused(shortGap.state, {
        scope: "ws-1",
        streamId: "stream-1",
        reviewId: "rev-c",
        action: "approve",
      }),
    ).toBe(true);

    // Contiguous seq 5 keeps review scope, then skipping seq 6 (seq 7) escalates to stream-wide.
    const contiguous = reduceEvent(
      revPause.state,
      makeEvent({ sequence: 5, eventId: "sg5", type: "decision.approved", reviewId: "rev-b" }),
    );
    expect(contiguous.stream.reconciliation.pauseScope).toBe("review");
    expect(
      isActionPaused(contiguous.state, {
        scope: "ws-1",
        streamId: "stream-1",
        reviewId: "rev-c",
        action: "approve",
      }),
    ).toBe(false);

    const laterGap = reduceEvent(
      contiguous.state,
      makeEvent({ sequence: 7, eventId: "sg7", type: "message.appended" }),
    );
    expect(laterGap.stream.reconciliation.pauseScope).toBe("stream");
    expect(laterGap.stream.reconciliation.requiredSequence).toBe(7);
    expect(
      isActionPaused(laterGap.state, {
        scope: "ws-1",
        streamId: "stream-1",
        reviewId: "rev-c",
        action: "approve",
      }),
    ).toBe(true);
  });

  test("resumes paused actions cleanly on fresh snapshot and rejects stale snapshots", () => {
    let state = createEventReducerState({ maxGapSize: 1 });
    state = reduceEvent(state, makeEvent({ sequence: 5, eventId: "e5" })).state;
    const gapped = reduceEvent(state, makeEvent({ sequence: 10, eventId: "e10" }));
    expect(gapped.snapshotRefreshRequested).toBe(true);
    state = gapped.state;

    // Stale snapshot behind liveCursor must not regress cursor or unpause actions.
    const staleSnap = reconcileSnapshot(state, {
      scope: "ws-1",
      streamId: "stream-1",
      sequence: 4,
      knownReviewIds: ["rev-1"],
    });
    expect(staleSnap.applied).toBe(false);
    expect(staleSnap.resumed).toBe(false);
    expect(staleSnap.stream.liveCursor).toBe(5);
    expect(
      isActionPaused(staleSnap.state, {
        scope: "ws-1",
        streamId: "stream-1",
        action: "approve",
      }),
    ).toBe(true);

    // Fresh snapshot advances cursor, seeds knownReviewIds, and resumes all paused actions.
    const freshSnap = reconcileSnapshot(state, {
      scope: "ws-1",
      streamId: "stream-1",
      sequence: 10,
      schemaVersion: "2026-02",
      knownReviewIds: ["rev-1", "rev-2"],
    });
    expect(freshSnap.applied).toBe(true);
    expect(freshSnap.resumed).toBe(true);
    expect(freshSnap.stream.liveCursor).toBe(10);
    expect(freshSnap.stream.reconciliation.status).toBe("idle");
    expect(freshSnap.stream.reconciliation.snapshotRefreshRequested).toBe(false);
    expect(listPausedReconciliations(freshSnap.state)).toEqual([]);
    expect(
      isActionPaused(freshSnap.state, {
        scope: "ws-1",
        streamId: "stream-1",
        action: "approve",
      }),
    ).toBe(false);

    // Post-reconciliation decision event for snapshot-known reviewId applies normally.
    const nextDecision = reduceEvent(
      freshSnap.state,
      makeEvent({
        schemaVersion: "2026-02",
        sequence: 11,
        eventId: "e11",
        type: "decision.applied",
        reviewId: "rev-2",
      }),
    );
    expect(nextDecision.status).toBe("applied");
    expect(nextDecision.stream.liveCursor).toBe(11);
  });

  test("keeps wire schemaVersion independent of npm semver and tolerates additive fields", () => {
    let state = createEventReducerState();
    const ev1 = makeEvent({
      schemaVersion: 7,
      sequence: 1,
      eventId: "wire-1",
      type: "message.appended",
      additiveFlag: true,
      payload: { text: "hello", nestedFutureField: { rank: 3 } },
    });
    const ev2 = makeEvent({
      schemaVersion: "wire-2027.04-draft",
      sequence: 2,
      eventId: "wire-2",
      type: "tool.completed",
      additiveMeta: ["a", "b"],
    });

    const r1 = reduceEvent(state, ev1);
    expect(r1.status).toBe("applied");
    expect(r1.stream.lastSchemaVersion).toBe(7);
    expect(r1.appliedEvents[0]).toEqual(ev1);
    state = r1.state;

    const r2 = reduceEvent(state, ev2);
    expect(r2.status).toBe("applied");
    expect(r2.stream.lastSchemaVersion).toBe("wire-2027.04-draft");
    expect(r2.appliedEvents[0]).toEqual(ev2);
  });

  test("keeps historical pagination isolated from liveCursor, gap detection, and live deduplication", () => {
    // 1. Historical page loaded before any live event leaves liveCursor null.
    let state = createEventReducerState({ maxGapSize: 2 });
    const preLive = applyHistoricalPage(state, [
      makeEvent({ sequence: 2, eventId: "h-2" }),
      makeEvent({ sequence: 1, eventId: "h-1" }),
    ]);
    expect(preLive.addedEvents.map((e) => e.sequence)).toEqual([2, 1]);
    expect(preLive.duplicateCount).toBe(0);
    const streamPreLive = getStreamState(preLive.state, "ws-1", "stream-1");
    expect(streamPreLive?.liveCursor).toBeNull();
    expect(streamPreLive?.historicalEvents.map((e) => e.sequence)).toEqual([1, 2]);
    state = preLive.state;

    // 2. Live stream establishes cursor at 10 and opens a buffered gap (waiting for 11, buffered 12).
    state = reduceEvent(state, makeEvent({ sequence: 10, eventId: "live-10" })).state;
    state = reduceEvent(state, makeEvent({ sequence: 12, eventId: "live-12" })).state;

    // 3. Loading an older page overlapping live-10 and h-2 must not alter liveCursor, gap, or reconciliation.
    const page = applyHistoricalPage(state, [
      makeEvent({ sequence: 2, eventId: "h-2" }),
      makeEvent({ sequence: 8, eventId: "h-8" }),
      makeEvent({ sequence: 9, eventId: "h-9" }),
      makeEvent({ sequence: 10, eventId: "live-10" }),
    ]);
    expect(page.addedEvents.map((e) => e.eventId)).toEqual(["h-8", "h-9"]);
    expect(page.duplicateCount).toBe(2);
    const streamAfterPage = getStreamState(page.state, "ws-1", "stream-1");
    expect(streamAfterPage?.liveCursor).toBe(10);
    expect(streamAfterPage?.gapStartSequence).toBe(11);
    expect(streamAfterPage?.bufferedEvents.map((e) => e.sequence)).toEqual([12]);
    expect(streamAfterPage?.reconciliation.status).toBe("idle");
    state = page.state;

    // 4. Single-event historical mode also leaves liveCursor and gap intact.
    const singleHist = reduceEvent(state, makeEvent({ sequence: 7, eventId: "h-7" }), {
      mode: "historical",
    });
    expect(singleHist.status).toBe("historical");
    expect(singleHist.stream.liveCursor).toBe(10);
    expect(singleHist.stream.gapStartSequence).toBe(11);
    state = singleHist.state;

    // 5. Missing live sequence 11 arrives and drains 11 + 12 cleanly; live-10 replay still deduplicates.
    const fill = reduceEvent(state, makeEvent({ sequence: 11, eventId: "live-11" }));
    expect(fill.status).toBe("applied");
    expect(fill.appliedEvents.map((e) => e.sequence)).toEqual([11, 12]);
    expect(fill.stream.liveCursor).toBe(12);
    expect(fill.stream.gapStartSequence).toBeNull();

    const liveReplay = reduceEvent(fill.state, makeEvent({ sequence: 10, eventId: "live-10" }));
    expect(liveReplay.status).toBe("duplicate");
  });

  test("rejects malformed event envelopes and invalid reducer options at the boundary", () => {
    expect(() => createEventReducerState({ maxGapSize: -1 })).toThrow();
    expect(() => createEventReducerState({ maxGapSize: 1.5 })).toThrow();

    const state = createEventReducerState();
    expect(() => reduceEvent(state, makeEvent({ scope: "   " }))).toThrow();
    expect(() => reduceEvent(state, makeEvent({ streamId: "" }))).toThrow();
    expect(() => reduceEvent(state, makeEvent({ eventId: "" }))).toThrow();
    expect(() => reduceEvent(state, makeEvent({ type: "" }))).toThrow();
    expect(() => reduceEvent(state, makeEvent({ sequence: -1 }))).toThrow();
    expect(() => reduceEvent(state, makeEvent({ sequence: 1.2 }))).toThrow();
    expect(() => reduceEvent(state, makeEvent({ schemaVersion: "" }))).toThrow();
    expect(() => reduceEvent(state, makeEvent({ schemaVersion: Number.NaN }))).toThrow();
  });
});
