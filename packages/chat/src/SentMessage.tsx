import type { DraftPaste } from "@kb.ui/chat-core";
import * as React from "react";
import { PasteChip } from "./PasteChip";

export interface SentMessageLabels {
  readonly messageLabel?: string | undefined;
  readonly scrollLabel?: string | undefined;
  readonly showAll?: ((wordCount: number) => string) | undefined;
  readonly showLess?: string | undefined;
}

export interface SentMessageProps
  extends Omit<React.ComponentPropsWithoutRef<"article">, "children"> {
  readonly text?: string | undefined;
  readonly label?: string | undefined;
  readonly labels?: SentMessageLabels | undefined;
  readonly open?: boolean | undefined;
  readonly defaultOpen?: boolean | undefined;
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
  readonly pastes?: readonly DraftPaste[] | undefined;
  readonly onOpenPaste?: ((paste: DraftPaste) => void) | undefined;
  readonly children?: React.ReactNode | undefined;
}

const wordCount = (text: string): number => text.match(/\S+/g)?.length ?? 0;

function parseDurationMs(raw: string): number {
  if (!raw || raw === "0") return 0;
  const amount = Number.parseFloat(raw);
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return raw.endsWith("ms") ? amount : amount * 1000;
}

export function SentMessage({
  text,
  label,
  labels,
  open,
  defaultOpen = false,
  onOpenChange,
  pastes,
  onOpenPaste,
  className,
  children,
  ...rest
}: SentMessageProps) {
  const textRef = React.useRef<HTMLDivElement>(null);
  const fromHeightRef = React.useRef<number | null>(null);
  const animRef = React.useRef<Animation | null>(null);
  const [opened, setOpened] = React.useState(defaultOpen);
  const [overflows, setOverflows] = React.useState(false);
  const textId = React.useId();

  const isOpen = open ?? opened;
  const hasText = Boolean(text && text.length > 0);

  React.useLayoutEffect(() => {
    const el = textRef.current;
    if (!el || !text || isOpen) return;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isOpen, text]);

  React.useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    if (!isOpen) el.scrollTop = 0;
    const from = fromHeightRef.current;
    if (from === null) return;
    fromHeightRef.current = null;
    animRef.current?.cancel();
    animRef.current = null;

    const style = getComputedStyle(el);
    const duration = parseDurationMs(style.getPropertyValue("--kb-chat-fold-duration").trim());
    if (duration > 0 && typeof el.animate === "function") {
      const easing = style.getPropertyValue("--kb-chat-fold-easing").trim() || "ease";
      animRef.current = el.animate(
        { height: [`${from}px`, `${el.offsetHeight}px`] },
        { duration, easing },
      );
    }

    if (!isOpen && typeof el.scrollIntoView === "function") {
      const scrollHost = el.closest(".kb-chat-scroll");
      const topEdge = scrollHost ? scrollHost.getBoundingClientRect().top : 0;
      if (el.getBoundingClientRect().top < topEdge) {
        el.scrollIntoView({ block: "nearest" });
      }
    }
  }, [isOpen]);

  React.useEffect(() => () => animRef.current?.cancel(), []);

  const toggle = () => {
    fromHeightRef.current = textRef.current?.offsetHeight ?? null;
    const next = !isOpen;
    if (open === undefined) setOpened(next);
    onOpenChange?.(next);
  };

  const articleLabel = label ?? labels?.messageLabel ?? rest["aria-label"] ?? "You";
  const scrollLabel = labels?.scrollLabel ?? "Your message";
  const showLessLabel = labels?.showLess ?? "Show less";
  const words = hasText ? wordCount(text ?? "") : 0;
  const showAllLabel = labels?.showAll ? labels.showAll(words) : `Show all ${words} words`;

  return (
    <article
      {...rest}
      className={className ? `kb-chat-ask ${className}` : "kb-chat-ask"}
      aria-label={articleLabel}
    >
      {hasText && (
        <>
          <div
            ref={textRef}
            id={textId}
            className="kb-chat-said"
            data-clamped={isOpen ? "false" : "true"}
            {...(isOpen ? { role: "region", "aria-label": scrollLabel, tabIndex: 0 } : {})}
          >
            {text}
          </div>
          {(overflows || isOpen) && (
            <button
              type="button"
              className="kb-chat-more"
              aria-expanded={isOpen}
              aria-controls={textId}
              onClick={toggle}
            >
              {isOpen ? showLessLabel : showAllLabel}
            </button>
          )}
        </>
      )}
      {pastes && pastes.length > 0 && (
        <div className="kb-chat-tray">
          {pastes.map((paste) => (
            <PasteChip
              key={paste.id}
              paste={paste}
              origin={`paste-${paste.id}`}
              onOpen={onOpenPaste}
            />
          ))}
        </div>
      )}
      {children}
    </article>
  );
}
