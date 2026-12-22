import { useLayoutEffect, useRef } from "react";
import { usePrefersReducedMotion } from "../../utils/motion/usePrefersReducedMotion";

// Distance from the end that counts as back at the bottom.
const THRESHOLD = 8;
// Scroll events further apart than this are separate movements.
const REST_MS = 150;

/** Whether `element` can move, or stay put, against the content around it. */
function isDetached(element: Element) {
  const { position, overflowAnchor } = getComputedStyle(element);
  return position === "sticky" || position === "fixed" || overflowAnchor === "none";
}

/** Whether the rows inside `element` can move without the reader leaving their place. */
function scrollsItself(element: Element) {
  const { overflowY } = getComputedStyle(element);
  // Text overhanging its line leaves a few pixels to scroll, too few to matter here.
  const overflows = element.scrollHeight - element.clientHeight > THRESHOLD;
  return overflows && (overflowY === "auto" || overflowY === "scroll");
}

/** The first row from `start` whose movement on screen is the reader's. */
function findRow(
  start: Element | null,
  view: DOMRect,
  step: "nextElementSibling" | "previousElementSibling" = "nextElementSibling",
): Element | null {
  for (let element = start; element; element = element[step]) {
    const box = element.getBoundingClientRect();
    // No height can also mean `display: contents`, so look inside.
    if (box.height && (box.bottom <= view.top || box.top >= view.bottom)) continue;
    if (isDetached(element)) continue;
    // Content can grow inside a row cut off at the top, moving its top but not the reader.
    if (box.height && box.height <= view.height && box.top >= view.top) return element;
    if (scrollsItself(element)) continue;
    const row = findRow(element.firstElementChild, view);
    if (row) return row;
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
    // Starts from the last row, because searching a long log from the top is slow.
    const nextRow = (view: DOMRect) => {
      // A block can start scrolling itself after one of its rows was chosen.
      for (let around = row?.parentElement; around && around !== content; ) {
        if (isDetached(around) || scrollsItself(around)) row = null;
        around = around.parentElement;
      }
      const above = !row || row.getBoundingClientRect().top < view.top;
      const step = above ? "nextElementSibling" : "previousElementSibling";
      return findRow(row, view, step) ?? findRow(content.firstElementChild, view);
    };
    const record = () => {
      lastTop = viewport.scrollTop;
      lastGap = gapBelow();
      row = stuck.current ? null : nextRow(viewport.getBoundingClientRect());
      rowTop = row ? place(row) : 0;
    };
    // Scroll anchoring moves the offset but not the rows, so a row in view is the better witness.
    const travelled = () => {
      const moved = viewport.scrollTop - lastTop;
      if (!moved) return 0;
      // Without anchoring only the reader moves the offset. Older Safari has no such property.
      const anchored = [viewport, content].every(
        (element) => getComputedStyle(element).overflowAnchor === "auto",
      );
      // Moving up never resumes, so it needs no witness.
      if (!anchored || moved < 0) return moved;
      // Anchoring is off at the very top, where trimmed rows would read as travel.
      if (lastTop > 0 && row?.getBoundingClientRect().height) return rowTop - place(row);
      // Offset alone: movement that brought the end no closer was anchoring.
      return gapBelow() < lastGap - 1 ? moved : 0;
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
    // Positioned rows can turn over with no resize or anchoring, so note where they went.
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
