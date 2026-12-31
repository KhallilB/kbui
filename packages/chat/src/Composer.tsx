import {
  createDraftController,
  type DraftController,
  type DraftSendStatus,
  type NavTarget,
} from "@kb.ui/chat-core";
import { Button } from "@kb.ui/react";
import * as React from "react";
import { useChatContext } from "./Root";

export interface ComposerFile {
  readonly id: string;
  readonly name: string;
  readonly file?: File | undefined;
  readonly upload?: number | "failed" | undefined;
}
export interface ComposerPaste {
  readonly id: string;
  readonly text: string;
  readonly summary: string;
}
export interface ComposerSendPayload {
  readonly text: string;
  readonly files: readonly ComposerFile[];
  readonly pastes: readonly ComposerPaste[];
  readonly selection: NavTarget | null;
}
export type ComposerSendResult =
  | { readonly status: "ok" }
  | { readonly status: "failed" | "conflict"; readonly error?: string | undefined };
export interface ComposerProps {
  readonly className?: string | undefined;
  readonly controller?: DraftController | undefined;
  readonly value?: string | undefined;
  readonly defaultValue?: string | undefined;
  readonly onValueChange?: ((value: string) => void) | undefined;
  readonly label?: string | undefined;
  readonly placeholder?: string | undefined;
  readonly accept?: string | undefined;
  readonly running?: boolean | undefined;
  readonly stopping?: boolean | undefined;
  readonly offline?: boolean | undefined;
  readonly files?: readonly ComposerFile[] | undefined;
  readonly onAddFiles?: ((files: readonly File[]) => void) | undefined;
  readonly onRemoveFile?: ((id: string) => void) | undefined;
  readonly onRetryFile?: ((id: string) => void) | undefined;
  readonly onOpenPaste?: ((paste: ComposerPaste) => void) | undefined;
  readonly onSend?: ((payload: ComposerSendPayload) => unknown) | undefined;
  readonly onQueue?: ((payload: ComposerSendPayload) => unknown) | undefined;
  readonly onStop?: (() => void) | undefined;
  readonly toolbarStart?: React.ReactNode | undefined;
}

const SHORTCUT =
  typeof navigator !== "undefined" && /Mac|iP/.test(navigator.platform) ? "⌘ Return" : "Ctrl Enter";
const ICONS = {
  add: "M8 3.5v9M3.5 8h9",
  close: "m4.5 4.5 7 7m0-7-7 7",
  grow: "M9.5 3h3.5v3.5M13 3 9 7M6.5 13H3V9.5M3 13l4-4",
  shrink: "M12.5 7H9V3.5M9 7l4-4M3.5 9H7v3.5M7 9l-4 4",
} as const;
const icon = (d: string) => (
  <svg className="kb-chat-icon" viewBox="0 0 16 16" aria-hidden="true">
    <path d={d} />
  </svg>
);
const linesIn = (s: string) => s.trimEnd().split("\n").length;
const isLongPaste = (s: string) => linesIn(s) > 12 || s.trimEnd().length > 1200;
const pasteSummary = (s: string) => {
  const n = linesIn(s);
  if (n > 12) return `${n} lines`;
  const w = s.match(/\S+/g)?.length ?? 0;
  return `${w} ${w === 1 ? "word" : "words"}`;
};
const errStatus = (e: unknown): "failed" | "conflict" => {
  const o = e as { code?: string; status?: string } | null;
  return (o?.code ?? o?.status) === "conflict" ? "conflict" : "failed";
};
const hasFileDrag = (dt: DataTransfer | null) =>
  !dt || dt.types.length === 0 || [...dt.types].includes("Files");

function resolveHint(s: {
  hasPrompt: boolean;
  dropping: boolean;
  failedUploads: number;
  goingUploads: number;
  sendStatus: DraftSendStatus;
  canQueueContent: boolean;
  offline: boolean;
  tall: boolean;
  touch: boolean;
}): string | null {
  if (s.hasPrompt) return null;
  if (s.dropping) return "Drop to attach";
  if (s.failedUploads > 0)
    return `${s.failedUploads === 1 ? "A file" : `${s.failedUploads} files`} didn’t upload.`;
  if (s.goingUploads > 0) return "Send is on once it uploads.";
  if (s.sendStatus === "conflict" || s.sendStatus === "failed") return "Your draft is still here.";
  if (s.canQueueContent) return s.offline ? "Sends when you’re back." : "Sends when this finishes.";
  if (s.tall && !s.touch) return `${SHORTCUT} sends`;
  return null;
}

function useDraftOwnership(p: ComposerProps) {
  const [c, v, d] = [
    p.controller !== undefined,
    p.value !== undefined,
    p.defaultValue !== undefined,
  ];
  if ((c && (v || d)) || (v && d))
    throw new Error("kb-chat: Single-writer violation — mixed draft props.");
  const mode = c ? "controller" : v ? "controlled" : "uncontrolled";
  const init = React.useRef(mode);
  if (init.current !== mode)
    throw new Error("kb-chat: Single-writer violation — switched draft ownership.");
}

export function Composer(p: ComposerProps) {
  useDraftOwnership(p);
  const ownedRef = React.useRef<DraftController | null>(null);
  if (!p.controller && !ownedRef.current)
    ownedRef.current = createDraftController({ text: p.value ?? p.defaultValue ?? "" });
  const ctrl = p.controller ?? (ownedRef.current as DraftController);
  const snap = React.useSyncExternalStore(ctrl.subscribe, ctrl.getSnapshot, ctrl.getSnapshot);
  const chat = useChatContext();
  const fieldRef = React.useRef<HTMLTextAreaElement>(null);
  const pickerRef = React.useRef<HTMLInputElement>(null);
  const hintId = React.useId();
  const [tall, setTall] = React.useState(false);
  const [over, setOver] = React.useState(false);
  const [dropping, setDropping] = React.useState(false);
  const [localFiles, setLocalFiles] = React.useState<readonly ComposerFile[]>([]);
  const [pastes, setPastes] = React.useState<readonly ComposerPaste[]>([]);
  const r = React.useRef({
    drag: 0,
    plain: false,
    undo: [] as { paste: ComposerPaste; text: string }[],
    redo: [] as { paste: ComposerPaste; text: string }[],
    seq: 0,
    send: snap.sendStatus,
    offline: p.offline ?? false,
    value: p.value,
    onValueChange: p.onValueChange,
    files: [] as readonly ComposerFile[],
    pastes: [] as readonly ComposerPaste[],
    failedIds: new Set<string>(),
  });
  const [draftText, files] = [p.value ?? snap.text, p.files ?? localFiles];
  r.current.value = p.value;
  r.current.onValueChange = p.onValueChange;
  r.current.files = files;
  r.current.pastes = pastes;
  const say = React.useCallback(
    (m: string, tag: string) => chat?.announce(m, `${tag}:${++r.current.seq}`),
    [chat],
  );
  const [running, stopping, offline] = [
    p.running ?? false,
    p.stopping ?? false,
    p.offline ?? false,
  ];
  const busy = running || offline;
  const failedUploads = files.filter((f) => f.upload === "failed").length;
  const goingUploads = files.filter((f) => typeof f.upload === "number").length;
  const hasAttachments = files.length > 0 || pastes.length > 0;
  const hasContent = draftText.trim().length > 0 || hasAttachments;
  const handler = busy ? p.onQueue : p.onSend;
  const canSubmit =
    Boolean(handler) &&
    hasContent &&
    !snap.selectionPrompt &&
    !goingUploads &&
    !failedUploads &&
    snap.sendStatus !== "sending";

  React.useLayoutEffect(() => {
    ctrl.setHasAttachments?.(hasAttachments);
    return () => {
      ctrl.setHasAttachments?.(false);
    };
  }, [ctrl, hasAttachments]);

  React.useLayoutEffect(() => {
    const el = fieldRef.current;
    if (!el) return;
    const sync = () => {
      if (typeof CSS === "undefined" || !CSS.supports?.("field-sizing", "content")) {
        el.style.height = "auto";
        if (!tall) el.style.height = `${el.scrollHeight}px`;
      }
      if (!tall) setOver(el.scrollHeight > el.clientHeight + 1);
    };
    sync();
    if (!draftText && tall) setTall(false);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [draftText, tall]);

  const sized = React.useRef(tall);
  React.useLayoutEffect(() => {
    if (sized.current === tall) return;
    sized.current = tall;
    if (!draftText) return;
    // Re-focusing scrolls the cursor back into view at the new height.
    fieldRef.current?.blur();
    fieldRef.current?.focus();
  }, [tall, draftText]);

  React.useEffect(() => {
    const st = r.current;
    if (st.send !== snap.sendStatus) {
      st.send = snap.sendStatus;
      if (snap.sendStatus === "failed" || snap.sendStatus === "conflict")
        say("Your message didn’t send. It’s still here.", "send-error");
    }
    if (st.offline !== offline) {
      st.offline = offline;
      say(
        offline ? "You’re offline. Messages wait here until you’re back." : "Back online.",
        "offline",
      );
    }
    const nextFailed = new Set<string>();
    for (const f of files) {
      if (f.upload !== "failed") continue;
      nextFailed.add(f.id);
      if (!st.failedIds.has(f.id)) say(`${f.name} didn’t upload.`, "file-failed");
    }
    st.failedIds = nextFailed;
  }, [snap.sendStatus, offline, files, say]);

  const attachFiles = (incoming: readonly File[]) => {
    if (!incoming.length) return;
    p.onAddFiles?.(incoming);
    if (p.files === undefined) {
      const next = incoming.map((file) => ({
        id: `file-${++r.current.seq}`,
        name: file.name,
        file,
      }));
      r.current.files = [...r.current.files, ...next];
      setLocalFiles((prev) => [...prev, ...next]);
    }
  };
  const onText = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    const next = e.currentTarget.value;
    if (next === draftText) return;
    const it = (e.nativeEvent as InputEvent | undefined)?.inputType;
    if (it !== "historyUndo" && it !== "historyRedo") r.current.redo = [];
    if (p.value === undefined) ctrl.setText(next);
    else r.current.value = next;
    p.onValueChange?.(next);
  };
  const submit = () => {
    if (!canSubmit || !handler) return;
    if (p.value !== undefined && snap.text !== p.value) ctrl.setText(p.value);
    const frozen = ctrl.beginSend();
    if (frozen.sendStatus !== "sending") return;
    const payload: ComposerSendPayload = {
      text: draftText,
      files,
      pastes,
      selection: frozen.frozenSelection,
    };
    const sentFiles = new Set(payload.files.map((f) => f.id));
    const sentPastes = new Set(payload.pastes.map((x) => x.id));
    const fail = (status: "failed" | "conflict", msg?: string) => {
      const cur = ctrl.getSnapshot().sendStatus;
      if (cur !== "failed" && cur !== "conflict")
        status === "conflict" ? ctrl.conflictSend(msg) : ctrl.failSend(msg);
    };
    const settle = (res: unknown) => {
      const obj = res as { status?: string; error?: string } | null;
      if (obj && (obj.status === "failed" || obj.status === "conflict"))
        return fail(obj.status, obj.error);
      if (ctrl.getSnapshot().sendStatus !== "sending") return;
      const hasRemaining =
        r.current.files.some((f) => !sentFiles.has(f.id)) ||
        r.current.pastes.some((x) => !sentPastes.has(x.id));
      const clearedText =
        r.current.value !== undefined
          ? r.current.value === draftText
          : ctrl.getSnapshot().text === draftText;
      ctrl.setHasAttachments?.(hasRemaining);
      ctrl.completeSend(hasRemaining);
      if (r.current.value !== undefined && clearedText) r.current.onValueChange?.("");
      if (p.files === undefined) setLocalFiles((prev) => prev.filter((f) => !sentFiles.has(f.id)));
      setPastes((prev) => prev.filter((x) => !sentPastes.has(x.id)));
      const keep = (xs: { paste: ComposerPaste; text: string }[]) =>
        xs
          .filter((x) => !sentPastes.has(x.paste.id))
          .map((x) => (clearedText && x.text === draftText ? { ...x, text: "" } : x));
      r.current.undo = keep(r.current.undo);
      r.current.redo = keep(r.current.redo);
      if (busy)
        say(
          offline ? "Queued. It sends when you’re back." : "Queued. It sends when this finishes.",
          "queued",
        );
      else chat?.notifySent?.();
    };
    try {
      const out = handler(payload);
      if (out && typeof (out as PromiseLike<unknown>).then === "function")
        void Promise.resolve(out).then(settle, (e: unknown) =>
          fail(errStatus(e), e instanceof Error ? e.message : undefined),
        );
      else settle(out);
    } catch (e) {
      fail(errStatus(e), e instanceof Error ? e.message : undefined);
    }
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Safari reports the Enter ending an IME composition as keyCode 229.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    const [cmd, key] = [e.metaKey || e.ctrlKey, e.key.toLowerCase()];
    r.current.plain = cmd && e.shiftKey && key === "v";
    if (cmd && (key === "z" || key === "y")) {
      const redo = key === "y" || e.shiftKey;
      const src = redo ? r.current.redo : r.current.undo;
      const top = src[src.length - 1];
      if (top && top.text === draftText) {
        e.preventDefault();
        src.pop();
        (redo ? r.current.undo : r.current.redo).push(top);
        setPastes((prev) =>
          redo ? [...prev, top.paste] : prev.filter((x) => x.id !== top.paste.id),
        );
        return;
      }
    }
    if (key === "escape" && tall) {
      e.stopPropagation();
      setTall(false);
    } else if (key === "enter" && !e.shiftKey && (!tall || cmd)) {
      e.preventDefault();
      submit();
    }
  };
  const onPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const text = e.clipboardData?.getData("text/plain") ?? "";
    const inline = r.current.plain;
    r.current.plain = false;
    if (inline || !isLongPaste(text)) return;
    e.preventDefault();
    const paste: ComposerPaste = {
      id: `paste-${++r.current.seq}`,
      text,
      summary: pasteSummary(text),
    };
    r.current.pastes = [...r.current.pastes, paste];
    setPastes((prev) => [...prev, paste]);
    r.current.undo.push({ paste, text: draftText });
    r.current.redo = [];
    say(`Pasted text added, ${paste.summary}.`, "paste-added");
  };
  const removeFile = (id: string) => {
    p.onRemoveFile?.(id);
    if (p.files === undefined) setLocalFiles((prev) => prev.filter((x) => x.id !== id));
    fieldRef.current?.focus();
  };
  const removePaste = (id: string) => {
    r.current.undo = r.current.undo.filter((x) => x.paste.id !== id);
    r.current.redo = r.current.redo.filter((x) => x.paste.id !== id);
    setPastes((prev) => prev.filter((x) => x.id !== id));
    fieldRef.current?.focus();
  };
  const onDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (!hasFileDrag(e.dataTransfer)) return;
    e.preventDefault();
    r.current.drag += 1;
    setDropping(true);
  };
  const onDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (hasFileDrag(e.dataTransfer)) e.preventDefault();
  };
  const onDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!hasFileDrag(e.dataTransfer)) return;
    r.current.drag = Math.max(0, r.current.drag - 1);
    if (r.current.drag === 0) setDropping(false);
  };
  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (!hasFileDrag(e.dataTransfer)) return;
    e.preventDefault();
    r.current.drag = 0;
    setDropping(false);
    attachFiles([...(e.dataTransfer?.files ?? [])]);
  };
  const onStop = () => {
    say("Stopping.", "stopping");
    p.onStop?.();
  };

  const showStop = running && Boolean(p.onStop);
  const showSend = busy ? Boolean(p.onQueue) && (!showStop || hasContent) : true;
  const hint = resolveHint({
    hasPrompt: snap.selectionPrompt !== null,
    dropping,
    failedUploads,
    goingUploads,
    sendStatus: snap.sendStatus,
    canQueueContent: busy && Boolean(p.onQueue) && hasContent,
    offline,
    tall,
    touch: chat?.touch ?? false,
  });

  return (
    <div
      className={p.className ? `kb-chat-dock ${p.className}` : "kb-chat-dock"}
      data-tall={tall}
      data-dropping={dropping}
    >
      {offline && (
        <p className="kb-chat-offline">
          <strong>You’re offline.</strong> Messages wait here and send in order when you’re back.
        </p>
      )}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: drop zone augments keyboard Add files button. */}
      <div
        className="kb-chat-well kb-chat-composer"
        data-tall={tall}
        data-dropping={dropping}
        onDragEnter={onDragEnter}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        {(files.length > 0 || pastes.length > 0) && (
          <div className="kb-chat-tray">
            {files.map((f) => {
              const up =
                f.upload === undefined ? undefined : f.upload === "failed" ? "failed" : "going";
              const pct =
                typeof f.upload === "number" && Number.isFinite(f.upload)
                  ? Math.min(100, Math.max(0, Math.round(f.upload)))
                  : null;
              const st =
                pct !== null ? ({ "--kb-chat-sent": pct / 100 } as React.CSSProperties) : undefined;
              return (
                <span key={f.id} className="kb-chat-chip" data-upload={up} style={st}>
                  <span>{f.name}</span>
                  {pct !== null && <span className="kb-chat-id">{pct}%</span>}
                  {f.upload === "failed" && (
                    <>
                      <span>Didn’t upload</span>
                      {p.onRetryFile && (
                        <button
                          type="button"
                          className="kb-chat-chip-open"
                          aria-label={`Try ${f.name} again`}
                          onClick={() => p.onRetryFile?.(f.id)}
                        >
                          Try again
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    aria-label={`Remove ${f.name}`}
                    onClick={() => removeFile(f.id)}
                  >
                    {icon(ICONS.close)}
                  </button>
                </span>
              );
            })}
            {pastes.map((paste) => (
              <span key={paste.id} className="kb-chat-chip">
                {p.onOpenPaste ? (
                  <button
                    type="button"
                    className="kb-chat-chip-open"
                    aria-label={`Pasted text, ${paste.summary}`}
                    onClick={() => p.onOpenPaste?.(paste)}
                  >
                    Pasted text
                  </button>
                ) : (
                  <span>Pasted text</span>
                )}
                <span className="kb-chat-id">{paste.summary}</span>
                <button
                  type="button"
                  aria-label="Remove Pasted text"
                  onClick={() => removePaste(paste.id)}
                >
                  {icon(ICONS.close)}
                </button>
              </span>
            ))}
          </div>
        )}
        <textarea
          ref={fieldRef}
          rows={1}
          value={draftText}
          aria-label={p.label ?? "Message"}
          aria-describedby={hintId}
          enterKeyHint={tall ? "enter" : "send"}
          placeholder={p.placeholder ?? (running ? "Add a follow-up" : "Ask, or describe a change")}
          onChange={onText}
          onInput={onText}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
        />
        <div className="kb-chat-bar">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Add files"
            onClick={() => pickerRef.current?.click()}
          >
            {icon(ICONS.add)}
          </Button>
          <input
            ref={pickerRef}
            type="file"
            multiple
            hidden
            accept={p.accept}
            onChange={(e) => {
              attachFiles([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
          {(over || tall) && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={tall ? "Shrink message" : "Expand message"}
              onClick={() => setTall((x) => !x)}
            >
              {icon(tall ? ICONS.shrink : ICONS.grow)}
            </Button>
          )}
          {p.toolbarStart}
          <span id={hintId} className="kb-chat-hint" data-shown={hint !== null}>
            {hint}
          </span>
          <div className="kb-chat-send">
            {showStop && (
              <Button
                variant="secondary"
                disabled={stopping}
                focusableWhenDisabled
                onClick={onStop}
              >
                {stopping ? "Stopping" : "Stop"}
              </Button>
            )}
            {showSend && (
              <Button
                variant={hasContent ? "primary" : "ghost"}
                disabled={!canSubmit}
                focusableWhenDisabled
                onClick={submit}
              >
                {busy ? "Queue" : "Send"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
