import { type DraftPaste, sizeOf } from "./pastes";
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
export interface DraftFileRef {
  readonly id: string;
  readonly name: string;
  readonly mediaType?: string | undefined;
  readonly size?: number | undefined;
}
export interface DraftPayload {
  readonly text: string;
  readonly pastes: readonly DraftPaste[];
  readonly files: readonly DraftFileRef[];
  readonly target: NavTarget | null;
}
export interface DraftSnapshot {
  readonly text: string;
  readonly pastes: readonly DraftPaste[];
  readonly files: readonly DraftFileRef[];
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

const cloneTarget = (t: NavTarget | null): NavTarget | null =>
  t ? { kind: t.kind, ref: t.ref, label: t.label } : null;

const clonePaste = (p: DraftPaste): DraftPaste => ({ id: p.id, text: p.text, summary: p.summary });

const cloneFileRef = (f: DraftFileRef): DraftFileRef => ({
  id: f.id,
  name: f.name,
  ...(f.mediaType !== undefined ? { mediaType: f.mediaType } : {}),
  ...(f.size !== undefined ? { size: f.size } : {}),
});

let globalPasteSeq = 0;

function uniquePasteId(taken: ReadonlySet<string>): string {
  let id: string;
  do {
    id = `paste-${++globalPasteSeq}`;
  } while (taken.has(id));
  return id;
}

const mergeById = <T extends { readonly id: string }>(
  restored: readonly T[],
  current: readonly T[],
): readonly T[] => {
  const currentIds = new Set(current.map((item) => item.id));
  return [...restored.filter((item) => !currentIds.has(item.id)), ...current];
};

export function createDraftController(
  init: {
    readonly text?: string;
    readonly pastes?: readonly DraftPaste[];
    readonly files?: readonly DraftFileRef[];
    readonly selection?: NavTarget | null;
  } = {},
) {
  const { getSnapshot, subscribe, patch } = createStore<DraftSnapshot>({
    text: init.text ?? "",
    pastes: (init.pastes ?? []).map(clonePaste),
    files: (init.files ?? []).map(cloneFileRef),
    selection: cloneTarget(init.selection ?? null),
    frozenSelection: null,
    selectionPrompt: null,
    sendStatus: "idle",
  });
  let sendingText: string | null = null;
  let sendingPastes: ReadonlyMap<string, string> | null = null;
  let sendingFiles: ReadonlyMap<string, DraftFileRef> | null = null;
  let hasAttachments = false;
  const endWithError = (sendStatus: "failed" | "conflict", error?: string) => {
    sendingText = null;
    sendingPastes = null;
    sendingFiles = null;
    return patch({ sendStatus, error });
  };
  return {
    subscribe,
    getSnapshot,
    setText: (text: string) => (getSnapshot().text === text ? getSnapshot() : patch({ text })),
    addPaste(text: string, id?: string): DraftPaste {
      const cur = getSnapshot();
      const nextId = id ?? uniquePasteId(new Set(cur.pastes.map((p) => p.id)));
      const paste: DraftPaste = { id: nextId, text, summary: sizeOf(text) };
      const pastes = cur.pastes.some((p) => p.id === nextId)
        ? cur.pastes.map((p) => (p.id === nextId ? paste : p))
        : [...cur.pastes, paste];
      patch({ pastes });
      return paste;
    },
    removePaste(id: string) {
      const cur = getSnapshot();
      if (!cur.pastes.some((p) => p.id === id)) return cur;
      return patch({ pastes: cur.pastes.filter((p) => p.id !== id) });
    },
    inlinePaste(id: string, cursor?: number): number | null {
      const cur = getSnapshot();
      const paste = cur.pastes.find((p) => p.id === id);
      if (!paste) return null;
      const pos =
        cursor === undefined || !Number.isFinite(cursor)
          ? cur.text.length
          : Math.max(0, Math.min(cur.text.length, Math.trunc(cursor)));
      const text = `${cur.text.slice(0, pos)}${paste.text}${cur.text.slice(pos)}`;
      patch({ text, pastes: cur.pastes.filter((p) => p.id !== id) });
      return pos + paste.text.length;
    },
    setFiles(files: readonly DraftFileRef[]) {
      const cur = getSnapshot();
      if (files.length === 0 && cur.files.length === 0) return cur;
      return patch({ files: files.map(cloneFileRef) });
    },
    setHasAttachments(has: boolean) {
      hasAttachments = has;
      return getSnapshot();
    },
    setHostSelection(target: NavTarget | null) {
      const cur = getSnapshot();
      if (sameTarget(cur.selection, target))
        return cur.selectionPrompt ? patch({ selectionPrompt: null }) : cur;
      const hasDraft =
        cur.text.length > 0 || cur.pastes.length > 0 || cur.files.length > 0 || hasAttachments;
      // Mid-draft host selection changes prompt Keep/Switch instead of losing draft target.
      if (hasDraft && cur.selection && target)
        return patch({ selectionPrompt: { current: cur.selection, incoming: target } });
      return patch({ selection: cloneTarget(target), selectionPrompt: null });
    },
    keepSelection: () =>
      getSnapshot().selectionPrompt ? patch({ selectionPrompt: null }) : getSnapshot(),
    switchSelection() {
      const p = getSnapshot().selectionPrompt;
      return p ? patch({ selection: p.incoming, selectionPrompt: null }) : getSnapshot();
    },
    toPayload(): DraftPayload {
      const cur = getSnapshot();
      const target = cur.sendStatus === "sending" ? cur.frozenSelection : cur.selection;
      return {
        text: cur.text,
        pastes: cur.pastes.map(clonePaste),
        files: cur.files.map(cloneFileRef),
        target: cloneTarget(target),
      };
    },
    restore(payload: DraftPayload) {
      const cur = getSnapshot();
      const restoredPastes = payload.pastes.map(clonePaste);
      const restoredFiles = payload.files.map(cloneFileRef);
      const restoredTarget = cloneTarget(payload.target);
      const isEmpty = cur.text.length === 0 && cur.pastes.length === 0 && cur.files.length === 0;
      const sendStatus = cur.sendStatus === "sending" ? "sending" : "idle";
      if (isEmpty) {
        return patch({
          text: payload.text,
          pastes: restoredPastes,
          files: restoredFiles,
          selection: restoredTarget,
          selectionPrompt: null,
          sendStatus,
          error: undefined,
        });
      }
      const text =
        payload.text.length > 0 && cur.text.length > 0 && cur.text !== payload.text
          ? `${payload.text}\n${cur.text}`
          : payload.text || cur.text;
      // Re-key colliding restored paste IDs with different text so newer draft pastes are never dropped.
      const taken = new Set(cur.pastes.map((p) => p.id));
      const existingById = new Map(cur.pastes.map((p) => [p.id, p]));
      const incomingPastes: DraftPaste[] = [];
      for (const raw of restoredPastes) {
        const existing = existingById.get(raw.id);
        if (existing && existing.text === raw.text) continue;
        const id = taken.has(raw.id) ? uniquePasteId(taken) : raw.id;
        taken.add(id);
        incomingPastes.push({ ...raw, id });
      }
      return patch({
        text,
        pastes: [...incomingPastes, ...cur.pastes],
        files: mergeById(restoredFiles, cur.files),
        selection: cur.selection ?? restoredTarget,
        sendStatus,
        error: undefined,
      });
    },
    beginSend() {
      const cur = getSnapshot();
      // Send waits for selection prompt resolution and never re-freezes an in-flight send.
      if (cur.selectionPrompt || cur.sendStatus === "sending") return cur;
      sendingText = cur.text;
      sendingPastes = new Map(cur.pastes.map((p) => [p.id, p.text]));
      sendingFiles = new Map(cur.files.map((f) => [f.id, f]));
      return patch({ sendStatus: "sending", frozenSelection: cur.selection, error: undefined });
    },
    failSend: (error?: string) => endWithError("failed", error),
    conflictSend: (error?: string) => endWithError("conflict", error),
    completeSend(keepDraft?: boolean) {
      const cur = getSnapshot();
      const keepText = sendingText !== null && cur.text !== sendingText;
      const sentPastes = sendingPastes;
      const sentFiles = sendingFiles;
      const remainingPastes = sentPastes
        ? cur.pastes.filter((p) => sentPastes.get(p.id) !== p.text)
        : cur.pastes;
      const remainingFiles = sentFiles
        ? cur.files.filter((f) => {
            const sent = sentFiles.get(f.id);
            return (
              !sent ||
              sent.name !== f.name ||
              sent.mediaType !== f.mediaType ||
              sent.size !== f.size
            );
          })
        : cur.files;
      const keepSelection =
        keepText || remainingPastes.length > 0 || remainingFiles.length > 0 || Boolean(keepDraft);
      sendingText = null;
      sendingPastes = null;
      sendingFiles = null;
      return patch({
        text: keepText ? cur.text : "",
        pastes: remainingPastes,
        files: remainingFiles,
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
