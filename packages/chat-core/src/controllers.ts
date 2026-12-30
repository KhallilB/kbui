import * as core from "./receipts";
import type { NavTarget, PendingDecision, Revision } from "./types";

export interface ExternalStore<S> {
  readonly subscribe: (listener: () => void) => () => void;
  readonly getSnapshot: () => S;
}
export type DraftSendStatus = "idle" | "sending" | "failed" | "conflict";
export type ConnectionStatus = "connected" | "disconnected" | "reconnecting";
export type RunStatus = "idle" | "running" | "completed" | "failed" | "cancelled";
export type CancelStatus = "none" | "pending" | "acknowledged";
export interface SelectionPrompt {
  readonly current: NavTarget;
  readonly incoming: NavTarget;
}
export interface DraftSnapshot {
  readonly text: string;
  readonly selection: NavTarget | null;
  readonly frozenSelection: NavTarget | null;
  readonly selectionPrompt: SelectionPrompt | null;
  readonly sendStatus: DraftSendStatus;
  readonly error?: string | undefined;
}
export interface ReceiptSnapshot<R extends Revision = Revision> {
  readonly receipts: readonly core.ExecutionReceipt<R>[];
  readonly byCommandId: Readonly<Record<string, core.ExecutionReceipt<R>>>;
}
export interface RunSnapshot {
  readonly connectionStatus: ConnectionStatus;
  readonly runStatus: RunStatus;
  readonly cancelStatus: CancelStatus;
  readonly activeRunId: string | null;
  readonly error?: string | undefined;
}

function createStore<S>(initial: S) {
  let snap = initial;
  const listeners = new Set<() => void>();
  const set = (next: S): S => {
    if (Object.is(snap, next)) return snap;
    snap = next;
    for (const fn of [...listeners]) fn();
    return snap;
  };
  return {
    getSnapshot: (): S => snap,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    set,
    patch: (f: Partial<S>) => set({ ...snap, ...f }),
  };
}

const sameTarget = (a: NavTarget | null, b: NavTarget | null) =>
  a === b || (!!a && !!b && a.kind === b.kind && a.ref === b.ref && a.label === b.label);

export function createDraftController(
  init: { readonly text?: string; readonly selection?: NavTarget | null } = {},
) {
  const { getSnapshot, subscribe, patch } = createStore<DraftSnapshot>({
    text: init.text ?? "",
    selection: init.selection ?? null,
    frozenSelection: null,
    selectionPrompt: null,
    sendStatus: "idle",
  });
  let sendingText: string | null = null;
  let hasAttachments = false;
  const endWithError = (sendStatus: "failed" | "conflict", error?: string) => {
    sendingText = null;
    return patch({ sendStatus, error });
  };
  return {
    subscribe,
    getSnapshot,
    setText: (text: string) => (getSnapshot().text === text ? getSnapshot() : patch({ text })),
    setHasAttachments(has: boolean) {
      hasAttachments = has;
      return getSnapshot();
    },
    setHostSelection(target: NavTarget | null) {
      const cur = getSnapshot();
      if (sameTarget(cur.selection, target))
        return cur.selectionPrompt ? patch({ selectionPrompt: null }) : cur;
      // Mid-draft host selection changes prompt Keep/Switch instead of losing draft target.
      if ((cur.text.length > 0 || hasAttachments) && cur.selection && target)
        return patch({ selectionPrompt: { current: cur.selection, incoming: target } });
      return patch({ selection: target, selectionPrompt: null });
    },
    keepSelection: () =>
      getSnapshot().selectionPrompt ? patch({ selectionPrompt: null }) : getSnapshot(),
    switchSelection() {
      const p = getSnapshot().selectionPrompt;
      return p ? patch({ selection: p.incoming, selectionPrompt: null }) : getSnapshot();
    },
    beginSend() {
      const cur = getSnapshot();
      // Send waits for selection prompt resolution and never re-freezes an in-flight send.
      if (cur.selectionPrompt || cur.sendStatus === "sending") return cur;
      sendingText = cur.text;
      return patch({ sendStatus: "sending", frozenSelection: cur.selection, error: undefined });
    },
    failSend: (error?: string) => endWithError("failed", error),
    conflictSend: (error?: string) => endWithError("conflict", error),
    completeSend(keepDraft?: boolean) {
      const cur = getSnapshot();
      const keepText = sendingText !== null && cur.text !== sendingText;
      const keepSelection = keepText || Boolean(keepDraft);
      sendingText = null;
      return patch({
        text: keepText ? cur.text : "",
        selection:
          !keepSelection && cur.selectionPrompt ? cur.selectionPrompt.incoming : cur.selection,
        sendStatus: "idle",
        frozenSelection: null,
        selectionPrompt: keepSelection ? cur.selectionPrompt : null,
        error: undefined,
      });
    },
  };
}
export type DraftController = ReturnType<typeof createDraftController>;

export function createReceiptController<R extends Revision = Revision>(
  init: readonly core.ExecutionReceipt<R>[] = [],
) {
  const toSnap = (receipts: readonly core.ExecutionReceipt<R>[]): ReceiptSnapshot<R> => ({
    receipts,
    byCommandId: Object.fromEntries(receipts.map((r) => [r.commandId, r])),
  });
  const { getSnapshot, subscribe, set } = createStore<ReceiptSnapshot<R>>(toSnap(init));
  const commit = (next: readonly core.ExecutionReceipt<R>[]) =>
    next === getSnapshot().receipts ? getSnapshot() : set(toSnap(next));
  return {
    subscribe,
    getSnapshot,
    submit(cmd: core.DecisionCommand<R>, res?: core.ReceiptUpdate<R>): core.ExecutionReceipt<R> {
      const out = core.submitDecisionCommand(getSnapshot().receipts, cmd, res);
      commit(out.receipts);
      return out.receipt;
    },
    acknowledge: (id: string, u: core.ReceiptUpdate<R>) =>
      commit(core.applyExecutionReceipt(getSnapshot().receipts, { ...u, commandId: id })),
    markTimedOut(id: string, reason?: string) {
      const cur = getSnapshot();
      const ex = cur.byCommandId[id];
      const next = ex ? core.markReceiptTimedOut(ex, reason) : undefined;
      return !next || next === ex
        ? cur
        : commit(cur.receipts.map((r) => (r.commandId === id ? next : r)));
    },
    reconcile(pending: readonly PendingDecision<R>[]): readonly core.ReconciledDecision<R>[] {
      const cur = getSnapshot();
      const out = core.reconcilePendingDecisions(pending, cur.receipts);
      const drifted = new Map<string, core.ExecutionReceipt<R>>();
      for (const i of out)
        if (i.revisionDrifted && i.receipt) drifted.set(i.receipt.commandId, i.receipt);
      if (drifted.size) commit(cur.receipts.map((r) => drifted.get(r.commandId) ?? r));
      return out;
    },
  };
}
export type ReceiptController<R extends Revision = Revision> = ReturnType<
  typeof createReceiptController<R>
>;

export function createRunController(init: { readonly connectionStatus?: ConnectionStatus } = {}) {
  const { getSnapshot, subscribe, patch } = createStore<RunSnapshot>({
    connectionStatus: init.connectionStatus ?? "connected",
    runStatus: "idle",
    cancelStatus: "none",
    activeRunId: null,
  });
  const transition = (id: string, f: Partial<RunSnapshot>) =>
    getSnapshot().runStatus !== "running" || getSnapshot().activeRunId !== id
      ? getSnapshot()
      : patch(f);
  return {
    subscribe,
    getSnapshot,
    setConnectionStatus: (s: ConnectionStatus) =>
      // Disconnect != Cancel: transport changes never alter runStatus or cancelStatus.
      getSnapshot().connectionStatus === s ? getSnapshot() : patch({ connectionStatus: s }),
    startRun: (id: string) =>
      patch({ activeRunId: id, runStatus: "running", cancelStatus: "none", error: undefined }),
    requestCancel: () =>
      getSnapshot().runStatus !== "running" || getSnapshot().cancelStatus !== "none"
        ? getSnapshot()
        : patch({ cancelStatus: "pending" }),
    acknowledgeCancel: (id: string) =>
      transition(id, { runStatus: "cancelled", cancelStatus: "acknowledged" }),
    completeRun: (id: string) =>
      transition(id, { runStatus: "completed", cancelStatus: "none", error: undefined }),
    failRun: (id: string, error?: string) =>
      transition(id, { runStatus: "failed", cancelStatus: "none", error }),
  };
}
export type RunController = ReturnType<typeof createRunController>;
