import { Button } from "@kb.ui/react";
import * as React from "react";

export type ChatLayout = "wide" | "narrow";
export type ChatAnnouncement =
  | string
  | { readonly id?: string | number | undefined; readonly message: string };
export interface ChatDetail {
  readonly key?: string | number | undefined;
  readonly title: string;
  readonly content: React.ReactNode;
  readonly backTo?: string | undefined;
  readonly sheet?: boolean | undefined;
  readonly nested?: boolean | undefined;
  readonly returnFocusTo?: HTMLElement | string | null | undefined;
}
export interface ChatContextValue {
  readonly layout: ChatLayout;
  readonly touch: boolean;
  readonly paneOpen: boolean;
  readonly sheet: boolean;
  readonly announce: (message: string, key?: string | number) => void;
  readonly notifySent?: (() => void) | undefined;
  readonly subscribeSent?: ((listener: () => void) => () => void) | undefined;
}
export interface RootProps {
  readonly className?: string | undefined;
  readonly label?: string | undefined;
  readonly touch?: boolean | undefined;
  readonly detail?: ChatDetail | readonly ChatDetail[] | null | undefined;
  readonly onCloseDetail?: (() => void) | undefined;
  readonly announcement?: ChatAnnouncement | null | undefined;
  readonly children?: React.ReactNode | undefined;
}

let chatContext: React.Context<ChatContextValue | null> | null = null;
const getChatContext = () => {
  chatContext ??= React.createContext<ChatContextValue | null>(null);
  return chatContext;
};
export const useChatContext = (): ChatContextValue | null => React.useContext(getChatContext());

const keyOf = (msg: string, id?: string | number) =>
  id === undefined ? msg : `${String(id)}:${msg}`;
const noteOf = (v: ChatAnnouncement | null | undefined) => {
  const msg = (typeof v === "string" ? v : (v?.message ?? "")).trim();
  const id = typeof v === "object" && v !== null ? v.id : undefined;
  return msg ? { msg, id, key: keyOf(msg, id) } : null;
};

const icon = (d: string) => (
  <svg
    className="kb-chat-icon"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

const INTERACTIVE = "button, a, [tabindex]:not([tabindex='-1'])";

interface DetailFrame {
  trigger: HTMLElement | null;
  explicit: HTMLElement | string | null;
  scrollTop: number;
}

const captureTrigger = (scope: HTMLElement | null, clicked: HTMLElement | null) => {
  if (!scope || typeof document === "undefined") return null;
  if (clicked?.isConnected && scope.contains(clicked)) return clicked;
  const a = document.activeElement;
  if (a instanceof HTMLElement && scope.contains(a)) return a;
  return null;
};

const resolveOrigin = (scope: HTMLElement | null, explicit: HTMLElement | string | null) => {
  if (explicit instanceof HTMLElement && explicit.isConnected) return explicit;
  if (typeof explicit === "string" && scope) {
    return (
      [...scope.querySelectorAll<HTMLElement>("[data-origin]")].find(
        (el) => el.dataset.origin === explicit,
      ) ?? null
    );
  }
  return null;
};

const landFocus = (target: HTMLElement | null) => {
  if (!target) return;
  target.focus({ preventScroll: true });
  target.scrollIntoView?.({ block: "nearest" });
  const spot = target.closest<HTMLElement>(".kb-chat-review") ?? target;
  spot.dataset.returned = "";
  spot.addEventListener("animationend", () => delete spot.dataset.returned, { once: true });
};

export function Root(p: RootProps) {
  const touch = p.touch ?? false;
  const stack: readonly ChatDetail[] = Array.isArray(p.detail)
    ? p.detail
    : p.detail
      ? [p.detail]
      : [];
  const detail = stack.at(-1) ?? null;
  const rootRef = React.useRef<HTMLElement>(null);
  const mainRef = React.useRef<HTMLDivElement>(null);
  const paneRef = React.useRef<HTMLElement>(null);
  const bodyRefs = React.useRef<(HTMLElement | null)[]>([]);
  const paneTitleId = React.useId();
  const [measured, setMeasured] = React.useState<ChatLayout>("narrow");
  const init = noteOf(p.announcement);
  const [live, setLive] = React.useState(() => ({ msg: init?.msg ?? "", seq: init ? 1 : 0 }));
  const liveRef = React.useRef({ last: init?.key ?? null, prop: init?.key ?? null });
  const sentListenersRef = React.useRef(new Set<() => void>());

  const notifySent = React.useCallback(() => {
    for (const listener of sentListenersRef.current) listener();
  }, []);
  const subscribeSent = React.useCallback((listener: () => void) => {
    sentListenersRef.current.add(listener);
    return () => {
      sentListenersRef.current.delete(listener);
    };
  }, []);

  const announce = React.useCallback((message: string, key?: string | number) => {
    const msg = message.trim();
    const k = keyOf(msg, key);
    if (!msg || liveRef.current.last === k) return;
    liveRef.current.last = k;
    setLive((prev) => ({ msg, seq: prev.seq + 1 }));
  }, []);

  React.useEffect(() => {
    const next = noteOf(p.announcement);
    if ((next?.key ?? null) === liveRef.current.prop) return;
    liveRef.current.prop = next?.key ?? null;
    if (next) announce(next.msg, next.id);
  }, [p.announcement, announce]);

  React.useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const read = (es?: ResizeObserverEntry[]) =>
      setMeasured((el.clientWidth || es?.[0]?.contentRect?.width || 0) >= 760 ? "wide" : "narrow");
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout: ChatLayout = touch ? "narrow" : measured;
  const paneOpen = detail !== null;
  const depth = detail ? Math.max(stack.length, detail.nested ? 2 : 1) : 0;
  const isNested = depth > 1;
  const sheet = layout === "narrow" && !isNested && Boolean(detail?.sheet);
  const drilled = layout === "narrow" && paneOpen && !sheet;
  const showBack = layout === "narrow" || isNested;
  const backTo =
    detail?.backTo ||
    (stack.length > 1 ? stack[stack.length - 2]?.title.toLowerCase() : "") ||
    "chat";
  const topId = detail ? (detail.key ?? detail.title) : null;
  const ps = React.useRef({
    depth: 0,
    topId: null as string | number | null,
    frames: [] as DetailFrame[],
    lastMain: null as HTMLElement | null,
    lastPane: null as HTMLElement | null,
    ret: false,
  });

  if (detail && depth > ps.current.depth) {
    const fromPane = ps.current.depth > 0;
    const prevBody = fromPane
      ? (bodyRefs.current[Math.max(0, ps.current.depth - 1)] ?? bodyRefs.current[0] ?? null)
      : null;
    // Assign by index so StrictMode double-renders never duplicate frames.
    if (!fromPane) {
      ps.current.frames[0] = {
        trigger: captureTrigger(mainRef.current, ps.current.lastMain),
        explicit: stack[0]?.returnFocusTo ?? detail.returnFocusTo ?? null,
        scrollTop: 0,
      };
      if (depth > 1 && stack.length > 1) {
        ps.current.frames[depth - 1] = {
          trigger: null,
          explicit: detail.returnFocusTo ?? null,
          scrollTop: 0,
        };
      }
    } else {
      ps.current.frames[depth - 1] = {
        trigger: captureTrigger(prevBody, ps.current.lastPane),
        explicit: detail.returnFocusTo ?? null,
        scrollTop: prevBody?.scrollTop ?? 0,
      };
    }
  } else if (detail && depth === 1 && ps.current.depth === 1 && topId !== ps.current.topId) {
    const nextTrigger = captureTrigger(mainRef.current, ps.current.lastMain);
    if (nextTrigger) {
      ps.current.frames[0] = {
        trigger: nextTrigger,
        explicit: detail.returnFocusTo ?? null,
        scrollTop: 0,
      };
    }
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-check focus when Back unmounts on layout change.
  React.useLayoutEffect(() => {
    const st = ps.current;
    const prevDepth = st.depth;
    const prevTopId = st.topId;
    st.depth = depth;
    st.topId = topId;
    bodyRefs.current.length = stack.length;

    const scrollSheetOrigin = () => {
      if (!sheet) return;
      const frame = st.frames[0];
      const origin =
        resolveOrigin(mainRef.current, frame?.explicit ?? null) ??
        (frame?.trigger?.isConnected && mainRef.current?.contains(frame.trigger)
          ? frame.trigger
          : null);
      if (origin?.closest(".kb-chat-thread")) origin.scrollIntoView?.({ block: "nearest" });
    };

    if (depth > prevDepth) {
      if (stack.length === 1 && bodyRefs.current[0] && prevDepth > 0) {
        bodyRefs.current[0].scrollTop = 0;
      }
      st.lastMain = null;
      st.lastPane = null;
      st.ret = false;
      paneRef.current?.querySelector<HTMLElement>("[data-first]")?.focus({ preventScroll: true });
      scrollSheetOrigin();
      return;
    }

    if (depth > 0 && depth < prevDepth) {
      const frame = st.frames[depth];
      st.frames.length = depth;
      const body = bodyRefs.current[stack.length - 1] ?? bodyRefs.current[0] ?? null;
      if (body && frame) body.scrollTop = frame.scrollTop;
      const a = typeof document !== "undefined" ? document.activeElement : null;
      const inMain = a instanceof HTMLElement && Boolean(mainRef.current?.contains(a));
      const need = st.ret || !inMain;
      st.ret = false;
      if (need) {
        const scope = body ?? paneRef.current;
        let target = resolveOrigin(scope, frame?.explicit ?? null);
        if (!target && frame?.trigger?.isConnected && scope?.contains(frame.trigger)) {
          target = frame.trigger;
        }
        target ??= paneRef.current?.querySelector<HTMLElement>("[data-first]") ?? null;
        landFocus(target);
      }
      return;
    }

    if (depth === 0 && prevDepth > 0) {
      const frame = st.frames[0];
      const lastMain = st.lastMain;
      const a = typeof document !== "undefined" ? document.activeElement : null;
      const inMain = a instanceof HTMLElement && Boolean(mainRef.current?.contains(a));
      const need = st.ret || !inMain;
      const fromPane = st.ret;
      st.frames = [];
      st.lastMain = null;
      st.lastPane = null;
      st.ret = false;
      if (need) {
        const scope = mainRef.current;
        let target = resolveOrigin(scope, frame?.explicit ?? null);
        if (!target && !fromPane && lastMain?.isConnected && scope?.contains(lastMain)) {
          target = lastMain;
        }
        if (!target && frame?.trigger?.isConnected && scope?.contains(frame.trigger)) {
          target = frame.trigger;
        }
        target ??= scope?.querySelector<HTMLElement>("textarea") ?? null;
        landFocus(target);
      }
      return;
    }

    if (depth > 0) {
      const a = typeof document !== "undefined" ? document.activeElement : null;
      const inPane = a instanceof HTMLElement && Boolean(paneRef.current?.contains(a));
      const inMain = a instanceof HTMLElement && Boolean(mainRef.current?.contains(a));
      if (topId !== prevTopId || (!inPane && (drilled || !inMain))) {
        paneRef.current?.querySelector<HTMLElement>("[data-first]")?.focus({ preventScroll: true });
      }
      if (topId !== prevTopId) scrollSheetOrigin();
    }
  }, [depth, topId, showBack, drilled, sheet, stack.length]);

  const closePane = () => {
    ps.current.ret = true;
    p.onCloseDetail?.();
  };
  const remember = (slot: "lastMain" | "lastPane") => (e: React.SyntheticEvent) => {
    const el = (e.target as HTMLElement | null)?.closest<HTMLElement>(INTERACTIVE);
    if (el) ps.current[slot] = el;
  };
  const rememberMain = remember("lastMain");
  const rememberPane = remember("lastPane");
  const ctx = React.useMemo(
    () => ({ layout, touch, paneOpen, sheet, announce, notifySent, subscribeSent }),
    [layout, touch, paneOpen, sheet, announce, notifySent, subscribeSent],
  );

  const ChatContext = getChatContext();

  return (
    <ChatContext.Provider value={ctx}>
      <section
        ref={rootRef}
        className={p.className ? `kb-chat ${p.className}` : "kb-chat"}
        data-layout={layout}
        data-touch={touch}
        data-pane={paneOpen ? "open" : "closed"}
        data-sheet={sheet}
        aria-label={p.label ?? "KB Chat"}
        onMouseDown={(e) => {
          if (touch && (e.target as HTMLElement | null)?.closest("button")) e.preventDefault();
        }}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !paneOpen || !p.onCloseDetail) return;
          e.stopPropagation();
          ps.current.ret = (e.target as HTMLElement | null)?.closest(".kb-chat-pane") !== null;
          p.onCloseDetail();
        }}
      >
        <div
          ref={mainRef}
          className="kb-chat-main"
          inert={drilled}
          onPointerDownCapture={rememberMain}
          onClickCapture={rememberMain}
          onKeyDownCapture={() => {
            ps.current.lastMain = null;
          }}
        >
          {p.children}
        </div>
        {detail && (
          <aside
            ref={paneRef}
            className="kb-chat-pane"
            data-sheet={sheet}
            aria-labelledby={paneTitleId}
          >
            <header>
              {showBack && (
                <Button data-first="" variant="ghost" onClick={closePane}>
                  {icon("M10 3.5 5.5 8l4.5 4.5")}
                  {`Back to ${backTo}`}
                </Button>
              )}
              <h3 id={paneTitleId} data-first={!showBack ? "" : undefined} tabIndex={-1}>
                {detail.title}
              </h3>
              {!showBack && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Close ${detail.title}`}
                  onClick={closePane}
                >
                  {icon("m4.5 4.5 7 7m0-7-7 7")}
                </Button>
              )}
            </header>
            {stack.map((item, idx) => {
              const isCurrent = idx === stack.length - 1;
              return (
                <section
                  key={item.key ?? idx}
                  ref={(el) => {
                    bodyRefs.current[idx] = el;
                  }}
                  className="kb-chat-pane-body"
                  aria-labelledby={isCurrent ? paneTitleId : undefined}
                  tabIndex={isCurrent ? 0 : undefined}
                  hidden={!isCurrent}
                  inert={!isCurrent}
                  onPointerDownCapture={rememberPane}
                  onClickCapture={rememberPane}
                  onKeyDownCapture={() => {
                    ps.current.lastPane = null;
                  }}
                >
                  {item.content}
                </section>
              );
            })}
          </aside>
        )}
        <p className="kb-chat-sr" role="status" aria-live="polite" aria-atomic="true">
          {live.msg ? <span key={live.seq}>{live.msg}</span> : null}
        </p>
      </section>
    </ChatContext.Provider>
  );
}
