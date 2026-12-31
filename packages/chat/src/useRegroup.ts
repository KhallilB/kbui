import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";

const tokenOf = (t: string) =>
  typeof document === "undefined"
    ? ""
    : getComputedStyle(document.documentElement).getPropertyValue(t).trim();

const durationOf = (t: string) => {
  const v = tokenOf(t);
  return (Number.parseFloat(v) || 0) * (v.endsWith("ms") ? 1 : 1000);
};

type Spot = { readonly el: HTMLElement; readonly x: number; readonly y: number };

/** Slides keyed children from their current visual position; fades new/leaving items via tokens. */
export function useRegroup(row: RefObject<HTMLElement | null>, key: string, beats = 0): void {
  const spots = useRef(new Map<string, Spot>());
  const running = useRef(new Map<string, Animation>());

  useEffect(() => {
    return () => {
      for (const a of running.current.values()) a.cancel();
    };
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` names the arrangement.
  useLayoutEffect(() => {
    const parent = row.current;
    if (!parent) return;
    const duration = durationOf("--kb-chat-regroup-duration");
    const fade = durationOf("--kb-chat-fade-duration");
    const beat = durationOf("--kb-chat-beat-duration");
    const travel = Number.parseFloat(tokenOf("--kb-chat-regroup-travel")) || 0;
    const easing = tokenOf("--kb-chat-regroup-easing") || "ease-out";
    const before = spots.current;
    const after = new Map<string, Spot>();
    const here = [...parent.querySelectorAll<HTMLElement>("[data-regroup]")];
    const leaving = [...before.keys()].some((id) => !here.some((el) => el.dataset.regroup === id));
    const delay = (beats + (leaving ? 1 : 0)) * beat;
    const track = (id: string, a: Animation) => {
      running.current.set(id, a);
      void a.finished.then(
        () => running.current.get(id) === a && running.current.delete(id),
        () => {},
      );
    };

    for (const el of here) {
      const id = el.dataset.regroup ?? "";
      const spot: Spot = { el, x: el.offsetLeft, y: el.offsetTop };
      after.set(id, spot);
      if (!before.size || typeof el.animate !== "function") continue;
      const old = before.get(id);
      if (!old) {
        running.current.get(id)?.cancel();
        const d = travel ? 1.8 * fade : fade;
        track(
          id,
          el.animate(
            { opacity: [0, 1] },
            { duration: d, delay: delay + 0.75 * beat, fill: "backwards" },
          ),
        );
        continue;
      }
      const m =
        typeof DOMMatrix === "function"
          ? new DOMMatrix(getComputedStyle(el).transform)
          : { m41: 0, m42: 0 };
      const [dx, dy] = [old.x + m.m41 - spot.x, old.y + m.m42 - spot.y];
      running.current.get(id)?.cancel();
      if ((dx || dy) && travel && duration > 0)
        track(
          id,
          el.animate(
            { transform: [`translate(${dx}px, ${dy}px)`, "none"] },
            { duration, easing, delay, fill: "backwards" },
          ),
        );
    }

    if (travel > 0 && fade > 0) {
      for (const [id, old] of before) {
        if (after.has(id) || typeof old.el.animate !== "function") continue;
        const g = old.el.cloneNode(true) as HTMLElement;
        g.inert = true;
        g.setAttribute("aria-hidden", "true");
        g.removeAttribute("id");
        delete g.dataset.regroup;
        g.style.cssText = `position:absolute;left:${old.x}px;top:${old.y}px;pointer-events:none`;
        parent.append(g);
        const rm = () => g.remove();
        g.animate(
          { opacity: [1, 0] },
          { duration: fade, delay: beats * beat, fill: "both" },
        ).finished.then(rm, rm);
      }
    }
    spots.current = after;
  }, [row, key, beats]);
}
