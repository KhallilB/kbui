import {
  createDraftController,
  type DraftController,
  type DraftSendStatus,
  type NavTarget,
} from "@kb.ui/chat-core";
import { Button } from "@kb.ui/react";
import * as React from "react";
import { useChatContext } from "./Root";

export interface ComposerSendPayload {
  readonly text: string;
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
  readonly running?: boolean | undefined;
  readonly stopping?: boolean | undefined;
  readonly offline?: boolean | undefined;
  readonly onSend?: ((payload: ComposerSendPayload) => unknown) | undefined;
  readonly onQueue?: ((payload: ComposerSendPayload) => unknown) | undefined;
  readonly onStop?: (() => void) | undefined;
  readonly toolbarStart?: React.ReactNode | undefined;
}

const SHORTCUT =
  typeof navigator !== "undefined" && /Mac|iP/.test(navigator.platform) ? "⌘ Return" : "Ctrl Enter";
const ICONS = {
  grow: "M9.5 3h3.5v3.5M13 3 9 7M6.5 13H3V9.5M3 13l4-4",
  shrink: "M12.5 7H9V3.5M9 7l4-4M3.5 9H7v3.5M7 9l-4 4",
} as const;
const icon = (d: string) => (
  <svg className="kb-chat-icon" viewBox="0 0 16 16" aria-hidden="true">
    <path d={d} />
  </svg>
);
const errStatus = (e: unknown): "failed" | "conflict" => {
  const o = e as { code?: string; status?: string } | null;
  return (o?.code ?? o?.status) === "conflict" ? "conflict" : "failed";
};

function resolveHint(s: {
  hasPrompt: boolean;
  sendStatus: DraftSendStatus;
  canQueueContent: boolean;
  offline: boolean;
  tall: boolean;
  touch: boolean;
}): string | null {
  if (s.hasPrompt) return null;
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
  const hintId = React.useId();
  const [tall, setTall] = React.useState(false);
  const [over, setOver] = React.useState(false);
  const r = React.useRef({
    seq: 0,
    send: snap.sendStatus,
    offline: p.offline ?? false,
    value: p.value,
    onValueChange: p.onValueChange,
  });
  r.current.value = p.value;
  r.current.onValueChange = p.onValueChange;
  const say = React.useCallback(
    (m: string, tag: string) => chat?.announce(m, `${tag}:${++r.current.seq}`),
    [chat],
  );

  const draftText = p.value ?? snap.text;
  const [running, stopping, offline] = [
    p.running ?? false,
    p.stopping ?? false,
    p.offline ?? false,
  ];
  const busy = running || offline;
  const hasContent = draftText.trim().length > 0;
  const handler = busy ? p.onQueue : p.onSend;
  const canSubmit =
    Boolean(handler) && hasContent && !snap.selectionPrompt && snap.sendStatus !== "sending";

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
  }, [snap.sendStatus, offline, say]);

  const onText = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    const next = e.currentTarget.value;
    if (next === draftText) return;
    if (p.value === undefined) ctrl.setText(next);
    else r.current.value = next;
    p.onValueChange?.(next);
  };
  const submit = () => {
    if (!canSubmit || !handler) return;
    if (p.value !== undefined && snap.text !== p.value) ctrl.setText(p.value);
    const frozen = ctrl.beginSend();
    if (frozen.sendStatus !== "sending") return;
    const payload: ComposerSendPayload = { text: draftText, selection: frozen.frozenSelection };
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
      ctrl.completeSend();
      if (r.current.value !== undefined && r.current.value === draftText)
        r.current.onValueChange?.("");
      if (busy)
        say(
          offline ? "Queued. It sends when you’re back." : "Queued. It sends when this finishes.",
          "queued",
        );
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
    if (key === "escape" && tall) {
      e.stopPropagation();
      setTall(false);
    } else if (key === "enter" && !e.shiftKey && (!tall || cmd)) {
      e.preventDefault();
      submit();
    }
  };
  const onStop = () => {
    say("Stopping.", "stopping");
    p.onStop?.();
  };

  const showStop = running && Boolean(p.onStop);
  const showSend = busy ? Boolean(p.onQueue) && (!showStop || hasContent) : true;
  const hint = resolveHint({
    hasPrompt: snap.selectionPrompt !== null,
    sendStatus: snap.sendStatus,
    canQueueContent: busy && Boolean(p.onQueue) && hasContent,
    offline,
    tall,
    touch: chat?.touch ?? false,
  });

  return (
    <div className={p.className ? `kb-chat-dock ${p.className}` : "kb-chat-dock"} data-tall={tall}>
      {offline && (
        <p className="kb-chat-offline">
          <strong>You’re offline.</strong> Messages wait here and send in order when you’re back.
        </p>
      )}
      <div className="kb-chat-well kb-chat-composer" data-tall={tall}>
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
        />
        <div className="kb-chat-bar">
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
