import { Button } from "@kb.ui/react";
import * as React from "react";
import { useChatContext } from "./Root";

export interface ChatMarkerProps {
  readonly children?: React.ReactNode | undefined;
  readonly carriedOver?: { readonly words: number; readonly rules: number } | undefined;
  readonly onBack?: (() => void) | undefined;
  readonly backLabel?: string | undefined;
  readonly announcement?: string | false | undefined;
  readonly backAnnouncement?: string | false | undefined;
  readonly className?: string | undefined;
}

let announcementSeq = 0;

function defaultWords(carriedOver?: { readonly words: number; readonly rules: number }) {
  if (!carriedOver) return "New chat from this answer. The first one is unchanged.";
  const w = carriedOver.words;
  const r = carriedOver.rules;
  return `New chat with ${w} ${w === 1 ? "word" : "words"} and ${r} ${r === 1 ? "rule" : "rules"} carried over. The first one is unchanged.`;
}

function defaultMountAnnouncement(carriedOver?: {
  readonly words: number;
  readonly rules: number;
}) {
  return carriedOver
    ? "New chat started with the context you chose."
    : "New chat from this answer.";
}

export function ChatMarker(p: ChatMarkerProps) {
  const chat = useChatContext();
  const btnRef = React.useRef<HTMLButtonElement>(null);
  const announceRef = React.useRef(chat?.announce);
  announceRef.current = chat?.announce;

  const mountMsg =
    p.announcement === false ? null : (p.announcement ?? defaultMountAnnouncement(p.carriedOver));

  React.useEffect(() => {
    if (!mountMsg) return;
    announceRef.current?.(mountMsg, `chat-marker-mount:${++announcementSeq}`);
  }, [mountMsg]);

  const handleBack = () => {
    const root = btnRef.current?.closest<HTMLElement>(".kb-chat") ?? null;
    if (p.backAnnouncement !== false) {
      chat?.announce(
        p.backAnnouncement ?? "Back in the first chat.",
        `chat-marker-back:${++announcementSeq}`,
      );
    }
    p.onBack?.();
    if (root && typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        const active = typeof document !== "undefined" ? document.activeElement : null;
        if (active instanceof HTMLElement && active !== document.body && root.contains(active)) {
          return;
        }
        const fallback =
          root.querySelector<HTMLElement>(".kb-chat-main textarea") ??
          root.querySelector<HTMLElement>(".kb-chat-scroll");
        fallback?.focus({ preventScroll: true });
      });
    }
  };

  return (
    <div
      className={p.className ? `kb-chat-break ${p.className}` : "kb-chat-break"}
      data-role="other"
    >
      <span>{p.children ?? defaultWords(p.carriedOver)}</span>
      {p.onBack && (
        <Button ref={btnRef} variant="ghost" size="sm" onClick={handleBack}>
          {p.backLabel ?? "Go back"}
        </Button>
      )}
    </div>
  );
}
