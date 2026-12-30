import { Button } from "@kb.ui/react";
import * as React from "react";
import { useChatContext } from "./Root";
import { useReader } from "./useReader";

const normalizeRole = (role: unknown): ChatItemRole =>
  role === "question" || role === "answer" ? role : "other";
const roleOf = (node: React.ReactNode): ChatItemRole =>
  normalizeRole(
    React.isValidElement<{ "data-role"?: string }>(node) ? node.props["data-role"] : "",
  );
const EARLIER_TEXT = {
  idle: "Show earlier messages",
  loading: "Loading",
  error: "Couldn’t load. Try again",
} as const;

export type ChatItemRole = "question" | "answer" | "other";
export type HistoryStatus = "idle" | "loading" | "error";
export type EarlierStatus = "none" | "idle" | "loading" | "error";
export interface ThreadProps<T> {
  readonly defaultItems?: never | undefined;
  readonly initialItems?: never | undefined;
  readonly endpoint?: never | undefined;
  readonly className?: string | undefined;
  readonly items: readonly T[];
  readonly getKey: (item: T, index: number) => React.Key;
  readonly getRole?: ((item: T, index: number) => ChatItemRole) | undefined;
  readonly renderItem: (item: T, index: number) => React.ReactNode;
  readonly label?: string | undefined;
  readonly historyStatus?: HistoryStatus | undefined;
  readonly onRetryHistory?: (() => void) | undefined;
  readonly earlierStatus?: EarlierStatus | undefined;
  readonly onLoadEarlier?: (() => void) | undefined;
  readonly welcome?: React.ReactNode | undefined;
  readonly starters?: readonly string[] | undefined;
  readonly onSelectStarter?: ((starter: string) => void) | undefined;
  readonly latestNeedsReview?: boolean | undefined;
  readonly hideJump?: boolean | undefined;
}

function useSingleWriter(hasItems: boolean, p: Record<string, unknown>) {
  const managed =
    p.defaultItems !== undefined || p.initialItems !== undefined || p.endpoint !== undefined;
  if (hasItems && managed)
    throw new Error("kb-chat: Single-writer violation — mixed controlled and managed props.");
  const mode = hasItems ? "controlled" : managed ? "managed" : "none";
  const initial = React.useRef(mode);
  if (initial.current !== mode)
    throw new Error("kb-chat: Single-writer violation — switched ownership across renders.");
}

export function Thread<T>(p: ThreadProps<T>) {
  useSingleWriter(p.items !== undefined, p as unknown as Record<string, unknown>);
  const items = p.items ?? [];
  const historyStatus = p.historyStatus ?? "idle";
  const earlierStatus = p.earlierStatus ?? "none";
  const chat = useChatContext();
  const reader = useReader();
  const [showLoading, setShowLoading] = React.useState(false);

  const lastKey =
    items.length > 0 ? p.getKey(items[items.length - 1] as T, items.length - 1) : null;
  const prevLastKey = React.useRef<React.Key | null>(lastKey);
  const syncProsePreFocus = React.useCallback(() => {
    const root = reader.contentRef.current;
    if (!root) return;
    for (const pre of root.querySelectorAll<HTMLElement>(".kb-chat-prose pre:not([tabindex])")) {
      if (!pre.closest("[data-kb-surface], [data-block]")) pre.setAttribute("tabindex", "0");
    }
  }, [reader.contentRef]);

  React.useLayoutEffect(() => {
    const appended =
      prevLastKey.current !== null && lastKey !== null && lastKey !== prevLastKey.current;
    prevLastKey.current = lastKey;
    reader.notifyItems(items.length > 0, appended);
    syncProsePreFocus();
  }, [items, lastKey, reader.notifyItems, syncProsePreFocus]);

  React.useLayoutEffect(() => {
    const root = reader.contentRef.current;
    if (!root || typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(syncProsePreFocus);
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, [reader.contentRef, syncProsePreFocus]);

  React.useEffect(() => chat?.subscribeSent?.(reader.follow), [chat, reader.follow]);

  React.useEffect(() => {
    if (historyStatus !== "loading") return setShowLoading(false);
    const id = setTimeout(() => setShowLoading(true), 400);
    return () => clearTimeout(id);
  }, [historyStatus]);

  const earlierRef = React.useRef({ status: earlierStatus, seq: 0 });
  React.useEffect(() => {
    const prev = earlierRef.current.status;
    earlierRef.current.status = earlierStatus;
    if (prev !== "loading") return;
    if (earlierStatus === "idle" || earlierStatus === "none")
      chat?.announce("Earlier messages loaded.", `earlier:${++earlierRef.current.seq}`);
    else if (earlierStatus === "error")
      chat?.announce("Couldn’t load earlier messages.", `earlier:${++earlierRef.current.seq}`);
  }, [earlierStatus, chat]);

  const starters = p.starters?.slice(0, 3) ?? [];
  const showEmpty =
    historyStatus === "idle" && !items.length && (p.welcome !== undefined || starters.length > 0);
  const showJump = reader.jump !== "hidden" && !p.hideJump && !chat?.sheet;
  const jumpText =
    reader.jump === "latest"
      ? "Jump to latest"
      : p.latestNeedsReview
        ? "Jump to review"
        : "Jump to new replies";

  return (
    <div className={p.className ? `kb-chat-view ${p.className}` : "kb-chat-view"}>
      <section
        ref={reader.scrollerRef}
        className="kb-chat-scroll"
        aria-label={p.label ?? "Conversation"}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region must be keyboard reachable.
        tabIndex={0}
      >
        <div className="kb-chat-extent">
          <div
            ref={reader.contentRef}
            className="kb-chat-thread"
            onClickCapture={(e) =>
              (e.target as HTMLElement | null)?.closest("[aria-expanded]") && reader.hold()
            }
          >
            {earlierStatus !== "none" && (
              <div className="kb-chat-turn" data-kind="earlier">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={earlierStatus === "loading"}
                  focusableWhenDisabled
                  onClick={() => {
                    reader.hold();
                    p.onLoadEarlier?.();
                  }}
                >
                  {EARLIER_TEXT[earlierStatus]}
                </Button>
              </div>
            )}
            {historyStatus === "loading" && showLoading && (
              <div className="kb-chat-turn kb-chat-history" data-kind="history-loading">
                <p>Loading the conversation</p>
              </div>
            )}
            {historyStatus === "error" && (
              <div className="kb-chat-turn kb-chat-history" data-kind="history-error">
                <p>Couldn’t load the conversation.</p>
                {p.onRetryHistory && (
                  <Button variant="secondary" size="sm" onClick={p.onRetryHistory}>
                    Try again
                  </Button>
                )}
              </div>
            )}
            {showEmpty && (
              <div className="kb-chat-turn" data-kind="empty">
                {p.welcome !== undefined && <p>{p.welcome}</p>}
                {starters.length > 0 && (
                  <ul>
                    {starters.map((s) => (
                      <li key={s}>
                        <button type="button" onClick={() => p.onSelectStarter?.(s)}>
                          {s}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {items.map((item, i) => {
              const node = p.renderItem(item, i);
              const role = p.getRole ? normalizeRole(p.getRole(item, i)) : roleOf(node);
              const wrapQuestion =
                role === "question" &&
                (!React.isValidElement(node) || node.type === React.Fragment);
              return (
                <div
                  key={p.getKey(item, i)}
                  className={role === "answer" ? "kb-chat-turn kb-chat-prose" : "kb-chat-turn"}
                  data-role={role}
                >
                  {wrapQuestion ? <div className="kb-chat-question-sticky">{node}</div> : node}
                </div>
              );
            })}
          </div>
        </div>
      </section>
      <div className="kb-chat-jump" data-shown={showJump} inert={!showJump}>
        <Button variant="secondary" onClick={reader.follow}>
          <svg
            className="kb-chat-icon"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M8 3.5v9m0 0-3.5-3.5M8 12.5l3.5-3.5" />
          </svg>
          {jumpText}
        </Button>
      </div>
    </div>
  );
}
