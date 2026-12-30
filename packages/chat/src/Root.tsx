import { Button } from "@kb.ui/react";
import * as React from "react";

export type ChatLayout = "wide" | "narrow";
export type ChatAnnouncement =
  | string
  | { readonly id?: string | number | undefined; readonly message: string };
export interface ChatDetail {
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
  readonly detail?: ChatDetail | null | undefined;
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

export function Root(p: RootProps) {
  const touch = p.touch ?? false;
  const detail = p.detail ?? null;
  const rootRef = React.useRef<HTMLElement>(null);
  const mainRef = React.useRef<HTMLDivElement>(null);
  const paneRef = React.useRef<HTMLElement>(null);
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
  const sheet = layout === "narrow" && Boolean(detail?.sheet);
  const drilled = layout === "narrow" && paneOpen && !sheet;
  const showBack = layout === "narrow" || Boolean(detail?.nested);
  const ps = React.useRef({
    open: false,
    trigger: null as HTMLElement | null,
    last: null as HTMLElement | null,
    explicit: null as HTMLElement | string | null,
    ret: false,
  });

  if (paneOpen && !ps.current.open && typeof document !== "undefined") {
    const a = document.activeElement;
    const active = a instanceof HTMLElement && mainRef.current?.contains(a) ? a : null;
    const clicked =
      ps.current.last?.isConnected && mainRef.current?.contains(ps.current.last)
        ? ps.current.last
        : null;
    ps.current.trigger = active ?? clicked;
    ps.current.explicit = detail.returnFocusTo ?? null;
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-check focus when Back unmounts on layout change.
  React.useLayoutEffect(() => {
    const st = ps.current;
    const prev = st.open;
    st.open = paneOpen;
    if (paneOpen && !prev) {
      paneRef.current?.querySelector<HTMLElement>("[data-first]")?.focus({ preventScroll: true });
      return;
    }
    if (paneOpen && prev) {
      const a = typeof document !== "undefined" ? document.activeElement : null;
      const inPane = a instanceof HTMLElement && Boolean(paneRef.current?.contains(a));
      const inMain = a instanceof HTMLElement && Boolean(mainRef.current?.contains(a));
      if (!inPane && (drilled || !inMain)) {
        paneRef.current?.querySelector<HTMLElement>("[data-first]")?.focus({ preventScroll: true });
      }
      return;
    }
    if (!paneOpen && prev) {
      const a = typeof document !== "undefined" ? document.activeElement : null;
      const root = rootRef.current;
      const need = st.ret || !(a instanceof HTMLElement) || !mainRef.current?.contains(a);
      let target: HTMLElement | null = null;
      if (need) {
        if (st.explicit instanceof HTMLElement && st.explicit.isConnected) target = st.explicit;
        else if (typeof st.explicit === "string" && root) {
          target =
            [...root.querySelectorAll<HTMLElement>(".kb-chat-main [data-origin]")].find(
              (el) => el.dataset.origin === st.explicit,
            ) ?? null;
        }
        target ??= st.trigger?.isConnected
          ? st.trigger
          : (root?.querySelector<HTMLElement>(".kb-chat-main textarea") ?? null);
      }
      ps.current = { open: false, trigger: null, last: null, explicit: null, ret: false };
      if (target) {
        target.focus({ preventScroll: true });
        target.scrollIntoView?.({ block: "nearest" });
        const spot = target.closest<HTMLElement>(".kb-chat-review") ?? target;
        spot.dataset.returned = "";
        spot.addEventListener("animationend", () => delete spot.dataset.returned, { once: true });
      }
    }
  }, [paneOpen, showBack, drilled]);

  const closePane = () => {
    ps.current.ret = true;
    p.onCloseDetail?.();
  };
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
          onPointerDownCapture={(e) => {
            const el = (e.target as HTMLElement | null)?.closest<HTMLElement>(
              "button, a, [tabindex]:not([tabindex='-1'])",
            );
            if (el) ps.current.last = el;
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
                  {`Back to ${detail.backTo ?? "chat"}`}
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
            {/* biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region must be keyboard reachable. */}
            <section className="kb-chat-pane-body" aria-labelledby={paneTitleId} tabIndex={0}>
              {detail.content}
            </section>
          </aside>
        )}
        <p className="kb-chat-sr" role="status" aria-live="polite" aria-atomic="true">
          {live.msg ? <span key={live.seq}>{live.msg}</span> : null}
        </p>
      </section>
    </ChatContext.Provider>
  );
}
