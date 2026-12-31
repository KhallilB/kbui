import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";

function tokenOf(token: string): string {
  if (typeof document === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(token).trim();
}

function durationOf(token: string): number {
  const value = tokenOf(token);
  const amount = Number.parseFloat(value) || 0;
  return value.endsWith("ms") ? amount : amount * 1000;
}

interface Spot {
  readonly el: HTMLElement;
  readonly x: number;
  readonly y: number;
}

/** Slides keyed children from their current visual position; fades new/leaving items via tokens. */
export function useRegroup(row: RefObject<HTMLElement | null>, key: string, beats = 0): void {
  const spots = useRef(new Map<string, Spot>());
  const running = useRef(new Map<string, Animation>());

  useEffect(
    () => () => {
      for (const anim of running.current.values()) anim.cancel();
      running.current.clear();
    },
    [],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` names the arrangement.
  useLayoutEffect(() => {
    const parent = row.current;
    if (!parent) return;

    const duration = durationOf("--kb-chat-regroup-duration");
    const fade = durationOf("--kb-chat-fade-duration");
    const travel = Number.parseFloat(tokenOf("--kb-chat-regroup-travel")) || 0;
    const easing = tokenOf("--kb-chat-regroup-easing") || "ease-out";
    const beat = durationOf("--kb-chat-beat-duration");
    const before = spots.current;
    const after = new Map<string, Spot>();

    const here = [...parent.querySelectorAll<HTMLElement>("[data-regroup]")];
    const leaving = [...before.keys()].some((id) => !here.some((el) => el.dataset.regroup === id));
    // Leaving buttons clear first so sliding buttons never cross them.
    const slide = {
      duration,
      easing,
      delay: (beats + (leaving ? 1 : 0)) * beat,
      fill: "backwards",
    } as const;

    const track = (id: string, anim: Animation) => {
      running.current.set(id, anim);
      void anim.finished.then(
        () => {
          if (running.current.get(id) === anim) running.current.delete(id);
        },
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
        track(
          id,
          el.animate(
            { opacity: [0, 1] },
            {
              duration: travel ? 1.8 * fade : fade,
              delay: slide.delay + 0.75 * beat,
              fill: "backwards",
            },
          ),
        );
        continue;
      }

      const inFlight =
        typeof DOMMatrix === "function"
          ? new DOMMatrix(getComputedStyle(el).transform)
          : { m41: 0, m42: 0 };
      const dx = old.x + inFlight.m41 - spot.x;
      const dy = old.y + inFlight.m42 - spot.y;
      running.current.get(id)?.cancel();
      if ((dx || dy) && travel && duration > 0) {
        track(id, el.animate({ transform: [`translate(${dx}px, ${dy}px)`, "none"] }, slide));
      }
    }

    if (travel > 0 && fade > 0) {
      for (const [id, old] of before) {
        if (after.has(id) || typeof old.el.animate !== "function") continue;
        const ghost = old.el.cloneNode(true) as HTMLElement;
        ghost.inert = true;
        ghost.setAttribute("aria-hidden", "true");
        ghost.removeAttribute("id");
        delete ghost.dataset.regroup;
        Object.assign(ghost.style, {
          position: "absolute",
          left: `${old.x}px`,
          top: `${old.y}px`,
          pointerEvents: "none",
        });
        parent.append(ghost);
        ghost
          .animate({ opacity: [1, 0] }, { duration: fade, delay: beats * beat, fill: "both" })
          .finished.then(
            () => ghost.remove(),
            () => ghost.remove(),
          );
      }
    }

    spots.current = after;
  }, [row, key, beats]);
}
