import * as React from "react";

const NEAR_END = 32;
const WORTH_A_JUMP = 80;
const SQUEEZE = 200;
const UP_KEYS = new Set(["ArrowUp", "PageUp", "Home"]);
const CONTROLS = new Set(["BUTTON", "INPUT", "SELECT", "TEXTAREA"]);
const INTENT_EVENTS = ["wheel", "keydown", "touchstart", "touchmove", "pointerdown"] as const;

export type ReaderJump = "hidden" | "latest" | "new";

export interface UseReaderResult {
  readonly scrollerRef: React.RefObject<HTMLElement | null>;
  readonly contentRef: React.RefObject<HTMLDivElement | null>;
  readonly jump: ReaderJump;
  readonly hold: () => void;
  readonly follow: () => void;
  readonly notifyItems: (hasItems: boolean, appended: boolean) => void;
}

interface ReaderActions {
  hold: () => void;
  follow: () => void;
  reconcile: () => void;
  sync: () => void;
}

/** Follows new content only for a reader at the end; anchors the first visible turn otherwise. */
export function useReader(): UseReaderResult {
  const scrollerRef = React.useRef<HTMLElement | null>(null);
  const contentRef = React.useRef<HTMLDivElement | null>(null);
  const stateRef = React.useRef({
    following: true,
    unseen: false,
    place: null as { el: Element; top: number } | null,
    waited: null as Element | null,
    last: 0,
  });
  const actionsRef = React.useRef<ReaderActions | null>(null);
  const [jump, setJump] = React.useState<ReaderJump>("hidden");

  React.useLayoutEffect(() => {
    const box = scrollerRef.current;
    const body = contentRef.current;
    if (!box || !body) return;
    const s = stateRef.current;
    let height = body.offsetHeight;
    let room = box.clientHeight;
    let held = 0;
    let squeezedAt = Number.NEGATIVE_INFINITY;
    let touchY = 0;

    const end = () => Math.max(0, box.scrollHeight - box.clientHeight);
    const top = (el: Element) => el.getBoundingClientRect().top;
    // Read back scrollTop because WebKit rounds or clamps fractional assignments.
    const setScroll = (y: number) => {
      box.scrollTop = y;
      s.last = box.scrollTop;
    };
    const reserve = (px: number) => {
      held = px;
      box.style.setProperty("--kb-chat-held", `${px}px`);
    };
    const refreshJump = () => {
      const away =
        !s.following &&
        (s.unseen || end() - box.scrollTop > WORTH_A_JUMP || held > body.offsetHeight + 1);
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
      if (Math.abs(shift) <= 0.25) return 0;
      const from = box.scrollTop;
      setScroll(Math.max(0, from + shift));
      s.place.top += box.scrollTop - from;
      if (!s.following) reserve(box.scrollTop + box.clientHeight);
      return shift;
    };
    const tallBusyReply = () => {
      const last = body.lastElementChild;
      if (!last?.matches(".kb-chat-turn")) return null;
      const root = last.firstElementChild;
      return root?.getAttribute("aria-busy") === "true" &&
        !CONTROLS.has(root.tagName) &&
        last.getBoundingClientRect().height > box.clientHeight
        ? last
        : null;
    };
    const sync = () => {
      if (held) reserve(0);
      const endPos = end();
      const reply = tallBusyReply();
      if (reply && reply !== s.waited) {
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
          s.waited = reply;
          s.following = false;
          s.unseen = true;
          mark();
          return refreshJump();
        }
      }
      setScroll(endPos);
      s.unseen = false;
      refreshJump();
    };
    const follow = () => {
      const reply = tallBusyReply();
      if (reply) s.waited = reply;
      s.following = true;
      s.unseen = false;
      sync();
    };
    const letGo = () => {
      if (end() <= 0 || box.scrollTop <= 0) return;
      s.following = false;
      mark();
      refreshJump();
    };
    const onIntent = (e: Event) => {
      const t = e.type;
      if (t === "wheel") {
        const dy = (e as WheelEvent).deltaY;
        if (dy < 0) letGo();
        else if (
          dy > 0 &&
          !s.following &&
          held > body.offsetHeight + 1 &&
          end() - box.scrollTop <= 2
        )
          follow();
      } else if (t === "keydown") {
        if (e.target === box && UP_KEYS.has((e as KeyboardEvent).key)) letGo();
      } else if (t === "pointerdown") {
        const pe = e as PointerEvent;
        if (e.target === box && (pe.offsetX > box.clientWidth || pe.offsetX < 0)) letGo();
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
      const reading = !s.following;
      const dy = box.scrollTop - s.last;
      // WebKit can pull scrollTop back while content lays out; absorb it instead of pausing.
      if (dy < -1 && !reading && body.offsetHeight !== height) {
        setScroll(s.last);
        return;
      }
      s.last = box.scrollTop;
      if (end() - box.scrollTop <= (dy < -1 ? 2 : NEAR_END)) {
        if (dy > 0 && !s.following) {
          s.following = true;
          s.unseen = false;
          reserve(0);
        }
      } else if (
        dy < -1 &&
        s.following &&
        box.clientHeight === room &&
        performance.now() - squeezedAt > SQUEEZE
      ) {
        s.following = false;
      }
      if (reading) keep();
      if (Math.abs(dy) > 0.5 || !reading) mark();
      refreshJump();
    };
    const reconcile = () => {
      if (box.clientHeight === 0 && body.offsetHeight === 0) return;
      const deltaHeight = body.offsetHeight - height;
      if (room > 0 && box.clientHeight < room) squeezedAt = performance.now();
      restoreGrow();
      room = box.clientHeight;
      height = body.offsetHeight;
      if (s.following) return sync();
      const shift = keep();
      if (deltaHeight - Math.max(0, shift) > 1) s.unseen = true;
      refreshJump();
    };
    const hold = () => {
      if (!s.following) {
        if (!s.place?.el.isConnected) mark();
        return;
      }
      s.following = false;
      mark();
      refreshJump();
    };

    actionsRef.current = { hold, follow, reconcile, sync };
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

  const hold = React.useCallback(() => actionsRef.current?.hold(), []);
  const follow = React.useCallback(() => actionsRef.current?.follow(), []);
  const notifyItems = React.useCallback((hasItems: boolean, appended: boolean) => {
    if (!hasItems) return;
    if (stateRef.current.following) actionsRef.current?.sync();
    else {
      if (appended) stateRef.current.unseen = true;
      actionsRef.current?.reconcile();
    }
  }, []);

  return { scrollerRef, contentRef, jump, hold, follow, notifyItems };
}
