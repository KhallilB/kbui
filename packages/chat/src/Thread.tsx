import { Button } from "@kb.ui/react";
import * as React from "react";
import { useChatContext } from "./Root";

const UP_KEYS = new Set(["ArrowUp", "PageUp", "Home"]);
const CONTROLS = new Set(["BUTTON", "INPUT", "SELECT", "TEXTAREA"]);
const normalizeRole = (role: unknown): ChatItemRole =>
  role === "question" || role === "answer" ? role : "other";
const roleOf = (node: React.ReactNode): ChatItemRole =>
  normalizeRole(
    React.isValidElement<{ "data-role"?: string }>(node) ? node.props["data-role"] : "",
  );
const INTENT_EVENTS = ["wheel", "keydown", "touchstart", "touchmove", "pointerdown"] as const;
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
  const scrollerRef = React.useRef<HTMLElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const stRef = React.useRef({
    following: true,
    unseen: false,
    place: null as { el: Element; top: number } | null,
    waited: null as Element | null,
    last: 0,
  });
  const readerRef = React.useRef<Record<"hold" | "reconcile" | "sync", () => void> | null>(null);
  const [jump, setJump] = React.useState<"hidden" | "latest" | "new">("hidden");
  const [showLoading, setShowLoading] = React.useState(false);

  React.useLayoutEffect(() => {
    const [box, body] = [scrollerRef.current, contentRef.current];
    if (!box || !body) return;
    const s = stRef.current;
    let [height, room] = [body.offsetHeight, box.clientHeight];
    let [held, squeezedAt, touchY] = [0, -1e9, 0];
    const end = () => Math.max(0, box.scrollHeight - box.clientHeight);
    const top = (el: Element) => el.getBoundingClientRect().top;
    const setScroll = (y: number) => {
      box.scrollTop = y;
      s.last = y;
    };
    const reserve = (px: number) => {
      held = px;
      box.style.setProperty("--kb-chat-held", `${px}px`);
    };
    const refreshJump = () => {
      const away =
        !s.following && (s.unseen || end() - box.scrollTop > 80 || held > body.offsetHeight + 1);
      setJump(away ? (s.unseen ? "new" : "latest") : "hidden");
    };
    const mark = () => {
      height = body.offsetHeight;
      const turns = [...body.children].filter((c) => (c as HTMLElement).dataset.kind !== "earlier");
      const el = turns.find((c) => c.getBoundingClientRect().bottom > top(box) + 1) ?? turns[0];
      s.place = el ? { el, top: top(el) - top(body) } : null;
      if (!s.following) reserve(box.scrollTop + box.clientHeight);
    };
    const keep = (): number => {
      if (!s.place?.el.isConnected) {
        mark();
        return 0;
      }
      const shift = top(s.place.el) - top(body) - s.place.top;
      if (Math.abs(shift) <= 0.5) return 0;
      const from = box.scrollTop;
      setScroll(Math.max(0, from + shift));
      s.place.top += box.scrollTop - from;
      if (!s.following) reserve(box.scrollTop + box.clientHeight);
      return shift;
    };
    const sync = () => {
      if (held) reserve(0);
      const endPos = end();
      const last = body.lastElementChild;
      const root = last?.matches(".kb-chat-turn") ? last.firstElementChild : null;
      const reply =
        root?.getAttribute("aria-busy") === "true" && !CONTROLS.has(root.tagName) ? last : null;
      if (reply && reply !== s.waited && reply.getBoundingClientRect().height > box.clientHeight) {
        const prev = reply.previousElementSibling;
        const prevQ =
          prev?.matches('[data-role="question"]') || prev?.querySelector('[data-role="question"]');
        const lead =
          prev && prevQ && top(reply) - top(prev) < box.clientHeight * 0.4 ? prev : reply;
        const waitAt = Math.max(
          0,
          box.scrollTop + top(lead) - top(box) - (lead === reply ? 12 : 0),
        );
        if (endPos - waitAt > 0.5) {
          setScroll(waitAt);
          [s.waited, s.following, s.unseen] = [reply, false, true];
          mark();
          return refreshJump();
        }
      }
      setScroll(endPos);
      s.unseen = false;
      refreshJump();
    };
    const letGo = () => {
      if (end() <= 0 || box.scrollTop <= 0) return;
      s.following = false;
      mark();
      refreshJump();
    };
    const onIntent = (e: Event) => {
      const t = e.type;
      if (
        (t === "wheel" && (e as WheelEvent).deltaY < 0) ||
        (t === "keydown" && e.target === box && UP_KEYS.has((e as KeyboardEvent).key)) ||
        (t === "pointerdown" && e.target === box && (e as PointerEvent).offsetX > box.clientWidth)
      ) {
        letGo();
      } else if (t === "touchstart" || t === "touchmove") {
        const y = (e as TouchEvent).touches[0]?.clientY ?? 0;
        if (t === "touchmove" && y > touchY + 2) letGo();
        touchY = y;
      }
    };
    const restoreGrow = () => {
      if (s.following || room <= 0 || box.clientHeight <= room) return false;
      room = box.clientHeight;
      reserve(s.last + room);
      setScroll(s.last);
      return true;
    };
    const onScroll = () => {
      if (restoreGrow()) return refreshJump();
      const [reading, dy] = [!s.following, box.scrollTop - s.last];
      s.last = box.scrollTop;
      if (end() - box.scrollTop <= (dy < -1 ? 2 : 32)) {
        if (dy > 0 && !s.following) {
          [s.following, s.unseen] = [true, false];
          reserve(0);
        }
      } else if (
        dy < -1 &&
        s.following &&
        box.clientHeight === room &&
        performance.now() - squeezedAt > 200
      )
        s.following = false;
      if (reading) keep();
      if (Math.abs(dy) > 0.5 || !reading) mark();
      refreshJump();
    };
    const reconcile = () => {
      if (box.clientHeight === 0 && body.offsetHeight === 0) return;
      const deltaHeight = body.offsetHeight - height;
      if (room > 0 && box.clientHeight < room) squeezedAt = performance.now();
      restoreGrow();
      [room, height] = [box.clientHeight, body.offsetHeight];
      if (s.following) return sync();
      const shift = keep();
      if (deltaHeight - Math.max(0, shift) > 1) s.unseen = true;
      refreshJump();
    };
    const hold = () => {
      if (!s.following) return;
      s.following = false;
      mark();
      refreshJump();
    };
    readerRef.current = { hold, reconcile, sync };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(reconcile) : null;
    setScroll(end());
    ro?.observe(body);
    ro?.observe(box);
    box.addEventListener("scroll", onScroll, { passive: true });
    for (const ev of INTENT_EVENTS) box.addEventListener(ev, onIntent, { passive: true });
    return () => {
      ro?.disconnect();
      box.removeEventListener("scroll", onScroll);
      for (const ev of INTENT_EVENTS) box.removeEventListener(ev, onIntent);
    };
  }, []);

  const lastKey =
    items.length > 0 ? p.getKey(items[items.length - 1] as T, items.length - 1) : null;
  const prevLastKey = React.useRef<React.Key | null>(lastKey);
  React.useLayoutEffect(() => {
    const appended =
      prevLastKey.current !== null && lastKey !== null && lastKey !== prevLastKey.current;
    prevLastKey.current = lastKey;
    if (!items.length) return;
    if (stRef.current.following) readerRef.current?.sync();
    else {
      if (appended) stRef.current.unseen = true;
      readerRef.current?.reconcile();
    }
  }, [items, lastKey]);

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

  const hold = () => readerRef.current?.hold();
  const follow = () => {
    [stRef.current.following, stRef.current.unseen] = [true, false];
    readerRef.current?.sync();
  };
  const starters = p.starters?.slice(0, 3) ?? [];
  const showEmpty =
    historyStatus === "idle" && !items.length && (p.welcome !== undefined || starters.length > 0);
  const showJump = jump !== "hidden" && !p.hideJump && !chat?.sheet;
  const jumpText =
    jump === "latest"
      ? "Jump to latest"
      : p.latestNeedsReview
        ? "Jump to review"
        : "Jump to new replies";

  return (
    <div className={p.className ? `kb-chat-view ${p.className}` : "kb-chat-view"}>
      <section
        ref={scrollerRef}
        className="kb-chat-scroll"
        aria-label={p.label ?? "Conversation"}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region must be keyboard reachable.
        tabIndex={0}
      >
        <div className="kb-chat-extent">
          <div
            ref={contentRef}
            className="kb-chat-thread"
            onClickCapture={(e) =>
              (e.target as HTMLElement | null)?.closest("[aria-expanded]") && hold()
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
                    hold();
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
                <div key={p.getKey(item, i)} className="kb-chat-turn" data-role={role}>
                  {wrapQuestion ? <div className="kb-chat-question-sticky">{node}</div> : node}
                </div>
              );
            })}
          </div>
        </div>
      </section>
      <div className="kb-chat-jump" data-shown={showJump} inert={!showJump}>
        <Button variant="secondary" onClick={follow}>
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
