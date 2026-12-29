import {
  applyExecutionReceipt,
  type DecisionCommand,
  type ExecutionReceipt,
  markReceiptTimedOut,
  type ReceiptUpdate,
  type ReconciledDecision,
  reconcilePendingDecisions,
  submitDecisionCommand,
} from "./receipts";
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
  readonly receipts: readonly ExecutionReceipt<R>[];
  readonly byCommandId: Readonly<Record<string, ExecutionReceipt<R>>>;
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
    subscribe(fn: () => void): () => void {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    set,
    patch: (fields: Partial<S>): S => set({ ...snap, ...fields }),
  };
}

const sameTarget = (a: NavTarget | null, b: NavTarget | null) =>
  a === b ||
  (a !== null && b !== null && a.kind === b.kind && a.ref === b.ref && a.label === b.label);

export function createDraftController(
  initial: { readonly text?: string; readonly selection?: NavTarget | null } = {},
) {
  const { getSnapshot, subscribe, patch } = createStore<DraftSnapshot>({
    text: initial.text ?? "",
    selection: initial.selection ?? null,
    frozenSelection: null,
    selectionPrompt: null,
    sendStatus: "idle",
  });
  return {
    subscribe,
    getSnapshot,
    setText: (text: string) => (getSnapshot().text === text ? getSnapshot() : patch({ text })),
    setHostSelection(target: NavTarget | null) {
      const cur = getSnapshot();
      if (sameTarget(cur.selection, target)) {
        return cur.selectionPrompt ? patch({ selectionPrompt: null }) : cur;
      }
      // Mid-draft host selection changes prompt Keep/Switch instead of losing draft target.
      if (cur.text.length > 0 && cur.selection && target) {
        return patch({ selectionPrompt: { current: cur.selection, incoming: target } });
      }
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
      // Send waits until the pending Keep/Switch selection prompt is resolved.
      if (cur.selectionPrompt !== null) return cur;
      return patch({ sendStatus: "sending", frozenSelection: cur.selection, error: undefined });
    },
    failSend: (error?: string) => patch({ sendStatus: "failed", error }),
    conflictSend: (error?: string) => patch({ sendStatus: "conflict", error }),
    completeSend: () =>
      patch({
        text: "",
        sendStatus: "idle",
        frozenSelection: null,
        selectionPrompt: null,
        error: undefined,
      }),
  };
}
export type DraftController = ReturnType<typeof createDraftController>;

function toReceiptSnap<R extends Revision>(
  receipts: readonly ExecutionReceipt<R>[],
): ReceiptSnapshot<R> {
  return { receipts, byCommandId: Object.fromEntries(receipts.map((r) => [r.commandId, r])) };
}

export function createReceiptController<R extends Revision = Revision>(
  initialReceipts: readonly ExecutionReceipt<R>[] = [],
) {
  const store = createStore<ReceiptSnapshot<R>>(toReceiptSnap(initialReceipts));
  const commit = (next: readonly ExecutionReceipt<R>[]) =>
    next === store.getSnapshot().receipts ? store.getSnapshot() : store.set(toReceiptSnap(next));
  return {
    subscribe: store.subscribe,
    getSnapshot: store.getSnapshot,
    submit(command: DecisionCommand<R>, hostResult?: ReceiptUpdate<R>): ExecutionReceipt<R> {
      const res = submitDecisionCommand(store.getSnapshot().receipts, command, hostResult);
      commit(res.receipts);
      return res.receipt;
    },
    acknowledge: (commandId: string, update: ReceiptUpdate<R>) =>
      commit(applyExecutionReceipt(store.getSnapshot().receipts, { ...update, commandId })),
    markTimedOut(commandId: string, reason?: string) {
      const cur = store.getSnapshot();
      const existing = cur.byCommandId[commandId];
      const updated = existing ? markReceiptTimedOut(existing, reason) : undefined;
      return !updated || updated === existing
        ? cur
        : commit(cur.receipts.map((r) => (r.commandId === commandId ? updated : r)));
    },
    reconcile(pending: readonly PendingDecision<R>[]): readonly ReconciledDecision<R>[] {
      const cur = store.getSnapshot();
      const reconciled = reconcilePendingDecisions(pending, cur.receipts);
      const drifted = new Map<string, ExecutionReceipt<R>>();
      for (const i of reconciled)
        if (i.revisionDrifted && i.receipt) drifted.set(i.receipt.commandId, i.receipt);
      if (drifted.size > 0) commit(cur.receipts.map((r) => drifted.get(r.commandId) ?? r));
      return reconciled;
    },
  };
}
export type ReceiptController<R extends Revision = Revision> = ReturnType<
  typeof createReceiptController<R>
>;

export function createRunController(
  initial: { readonly connectionStatus?: ConnectionStatus } = {},
) {
  const { getSnapshot, subscribe, patch } = createStore<RunSnapshot>({
    connectionStatus: initial.connectionStatus ?? "connected",
    runStatus: "idle",
    cancelStatus: "none",
    activeRunId: null,
  });
  const transition = (runId: string, f: Partial<RunSnapshot>) => {
    const cur = getSnapshot();
    return cur.runStatus !== "running" || cur.activeRunId !== runId ? cur : patch(f);
  };
  return {
    subscribe,
    getSnapshot,
    setConnectionStatus(connectionStatus: ConnectionStatus) {
      const cur = getSnapshot();
      // Disconnect != Cancel: transport changes never alter runStatus or cancelStatus.
      return cur.connectionStatus === connectionStatus ? cur : patch({ connectionStatus });
    },
    startRun: (runId: string) =>
      patch({ activeRunId: runId, runStatus: "running", cancelStatus: "none", error: undefined }),
    requestCancel() {
      const cur = getSnapshot();
      return cur.runStatus !== "running" || cur.cancelStatus !== "none"
        ? cur
        : patch({ cancelStatus: "pending" });
    },
    acknowledgeCancel: (runId: string) =>
      transition(runId, { runStatus: "cancelled", cancelStatus: "acknowledged" }),
    completeRun: (runId: string) =>
      transition(runId, { runStatus: "completed", cancelStatus: "none", error: undefined }),
    failRun: (runId: string, error?: string) =>
      transition(runId, { runStatus: "failed", cancelStatus: "none", error }),
  };
}
export type RunController = ReturnType<typeof createRunController>;
