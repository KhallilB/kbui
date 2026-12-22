import { useLayoutEffect, useRef } from "react";
import { usePrefersReducedMotion } from "../../utils/motion/usePrefersReducedMotion";

// Distance from the end that counts as back at the bottom.
const THRESHOLD = 8;
// Scroll events further apart than this are separate movements.
const REST_MS = 150;

/** The row holding `hit`: a nested scroller counts as one, and a sticky row never moves. */
function rowAround(hit: Element, content: Element): Element | null {
  let row = hit;
  for (let element: Element | null = hit; element && element !== content; ) {
    const { position, overflowY } = getComputedStyle(element);
    if (position === "sticky" || position === "fixed") return null;
    const scrolls = overflowY !== "visible" && overflowY !== "clip";
    // Text overhanging its line leaves a few pixels to scroll, too few to matter here.
    if (scrolls && element.scrollHeight - element.clientHeight > THRESHOLD) row = element;
    element = element.parentElement;
  }
  return row;
}

/** A row in view whose movement is the reader's, whatever the layout does elsewhere. */
function findRowInView(viewport: Element, content: Element): Element | null {
  const box = viewport.getBoundingClientRect();
  const top = Math.max(box.top, 0);
  const height = Math.min(box.bottom, window.innerHeight) - top;
  const root = viewport.getRootNode() as Document | ShadowRoot;
  // The middle can fall in a gap or a sticky row, so look around it too.
  for (const at of [0.5, 0.4, 0.6, 0.25, 0.75]) {
    const hit = root
      .elementsFromPoint?.(box.left + box.width / 2, top + height * at)
      .find((element) => element !== content && content.contains(element));
    const row = hit && rowAround(hit, content);
    if (row && row.getBoundingClientRect().height <= viewport.clientHeight) return row;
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
    let lastGap = Number.NaN;
    let positioned = false;
    let followedTo = 0;
    let row: Element | null = null;
    let rowTop = 0;
    // What is left of the way to the end that was there when this movement began.
    let remaining = Number.NaN;
    let movedAt = Number.NEGATIVE_INFINITY;

    const setStuck = (next: boolean) => {
      // Browser scroll anchoring would move a followed viewport off the bottom.
      viewport.style.overflowAnchor = next ? "none" : "";
      if (stuck.current === next) return;
      stuck.current = next;
      movedAt = Number.NEGATIVE_INFINITY;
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
    const place = (element: Element) =>
      element.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
    const record = () => {
      lastTop = viewport.scrollTop;
      lastGap = gapBelow();
      row = stuck.current ? null : findRowInView(viewport, content);
      rowTop = row ? place(row) : 0;
    };
    // Scroll anchoring moves the offset but not the rows, so a row in view is the better witness.
    const travelled = () => {
      const moved = viewport.scrollTop - lastTop;
      if (!moved) return 0;
      // Anchoring is off at the very top, where trimmed rows would read as travel.
      if (lastTop > 0 && row?.getBoundingClientRect().height) return rowTop - place(row);
      // Offset alone: movement that brought the end no closer was anchoring.
      return moved < 0 || gapBelow() < lastGap - 1 ? moved : 0;
    };
    const reachedSeenEnd = () => {
      const distance = travelled();
      const now = performance.now();
      // Turning back ends the movement, so the next one starts from the newest end.
      if (distance < 0) movedAt = Number.NEGATIVE_INFINITY;
      if (distance <= 0) return false;
      if (now - movedAt > REST_MS) remaining = lastGap;
      movedAt = now;
      remaining -= distance;
      return remaining <= THRESHOLD;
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
      else if (gap <= 1 || (top > lastTop && gap <= THRESHOLD)) setStuck(true);
      else if (!stuck.current && reachedSeenEnd()) setStuck(true);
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
    // Rows can turn over without a resize or a scroll, leaving the watched row's place stale.
    let frame = 0;
    const edits = new MutationObserver(() => {
      if (stuck.current || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        onUserScroll();
      });
    });
    edits.observe(content, { childList: true, characterData: true, subtree: true });
    return () => {
      viewport.removeEventListener("scroll", onUserScroll);
      observer?.disconnect();
      edits.disconnect();
      cancelAnimationFrame(frame);
      viewport.style.overflowAnchor = "";
    };
  }, [enabled]);

  return { viewportRef, contentRef };
}
