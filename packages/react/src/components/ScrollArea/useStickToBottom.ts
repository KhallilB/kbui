import { useLayoutEffect, useRef } from "react";
import { usePrefersReducedMotion } from "../../utils/motion/usePrefersReducedMotion";

// Distance from the end that counts as back at the bottom.
const THRESHOLD = 8;

// The last row drawn, through wrappers; rows without height and sticky footers are passed over.
function findLastRow(parent: Element): Element | null {
  for (let child = parent.lastElementChild; child; child = child.previousElementSibling) {
    const { position } = getComputedStyle(child);
    if (position === "sticky" || position === "fixed") continue;
    if (child.getBoundingClientRect().height) return findLastRow(child) ?? child;
  }
  return null;
}

export function useStickToBottom(
  enabled: boolean,
  onStickChange: ((stuck: boolean) => void) | undefined,
) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const turnedOff = useRef(false);
  const reduced = usePrefersReducedMotion();
  const latest = useRef({ reduced, onStickChange });
  useLayoutEffect(() => {
    latest.current = { reduced, onStickChange };
  });

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!enabled) turnedOff.current = true;
    if (!enabled || !viewport || !content) return;
    // NaN until first recorded, so a re-run never reads the current offset as movement.
    let lastTop = Number.NaN;
    let positioned = false;
    let followedTo = 0;
    let lastGap = Number.NaN;
    let lastRow: Element | null = null;
    let lastRowAt = 0;

    const setStuck = (next: boolean) => {
      // Browser scroll anchoring would move a followed viewport off the bottom.
      viewport.style.overflowAnchor = next ? "none" : "";
      if (stuck.current === next) return;
      stuck.current = next;
      latest.current.onStickChange?.(next);
    };
    const gapBelow = () => viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop;
    // A hidden area measures zero everywhere: compare nothing and start over once shown.
    const hidden = () => {
      if (viewport.clientHeight) return false;
      lastTop = lastGap = Number.NaN;
      positioned = false;
      return true;
    };
    const place = (row: Element) =>
      row.getBoundingClientRect().bottom - viewport.getBoundingClientRect().top;
    const record = () => {
      lastTop = viewport.scrollTop;
      lastGap = gapBelow();
      lastRow = findLastRow(content);
      lastRowAt = lastRow ? place(lastRow) : 0;
    };
    // Scroll anchoring moves offsets but not rows, so watch the row that was last.
    const reachedSeenEnd = () => {
      if (viewport.scrollTop === lastTop) return false;
      if (lastRow?.getBoundingClientRect().height) {
        return lastRowAt - place(lastRow) >= Math.max(1, lastGap - THRESHOLD);
      }
      // The row is gone: offsets alone, so anything doubtful stays disengaged.
      return viewport.scrollTop >= lastTop + lastGap - THRESHOLD && gapBelow() < lastGap - 1;
    };
    const follow = () => {
      if (hidden()) return;
      // Restarting a glide that has not landed lets a fast stream outrun it, so jump instead.
      const landed = viewport.scrollTop >= followedTo - 1;
      const behavior = positioned && landed && !latest.current.reduced ? "smooth" : "instant";
      followedTo = viewport.scrollHeight - viewport.clientHeight;
      viewport.scrollTo?.({ top: viewport.scrollHeight, behavior });
      positioned = true;
      record();
    };
    // Only upward movement disengages: our own scrolls go down, and a clamp lands on the end.
    const onScroll = () => {
      if (hidden()) return;
      const top = viewport.scrollTop;
      const gap = gapBelow();
      if (stuck.current && top < lastTop && gap > 1) setStuck(false);
      else if (gap <= 1 || (top > lastTop && gap <= THRESHOLD) || reachedSeenEnd()) setStuck(true);
      record();
    };
    // A capped log changes no size, so catching up after resuming cannot wait for a resize.
    const onUserScroll = () => {
      const paused = !stuck.current;
      onScroll();
      if (paused && stuck.current && gapBelow() > THRESHOLD) follow();
    };
    // A resize can beat the scroll event, so read any movement before following over it.
    const onResize = () => {
      onScroll();
      if (stuck.current) follow();
    };

    // Only turning the option on resets: Suspense also re-runs this effect, mid-read.
    setStuck(turnedOff.current || stuck.current);
    turnedOff.current = false;
    onResize();
    viewport.addEventListener("scroll", onUserScroll, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(onResize);
    observer?.observe(viewport);
    observer?.observe(content);
    return () => {
      viewport.removeEventListener("scroll", onUserScroll);
      observer?.disconnect();
      viewport.style.overflowAnchor = "";
    };
  }, [enabled]);

  return { viewportRef, contentRef };
}
