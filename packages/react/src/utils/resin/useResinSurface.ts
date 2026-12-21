import {
  type CSSProperties,
  type DOMAttributes,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { hitTest } from "../motion/gesture";
import { usePrefersReducedMotion } from "../motion/usePrefersReducedMotion";
import { registerSurface, usesCssRenderer } from "./compositor";
import { createSurface, type ResinMode, type ResinSurfaceOptions } from "./surface";

interface HeldPointer {
  id: number;
  lastWake: number;
  stop: () => void;
}

interface Binding {
  surface: ReturnType<typeof createSurface>;
  wake: () => void;
  invalidate: () => void;
}

const center = [0.5, 0.5] as const;
const isDisabled = (element: HTMLElement) =>
  element.matches(":disabled,[aria-disabled=true],[data-disabled]");
const clamp = (value: number) => Math.min(1, Math.max(0, value));

function position(rect: DOMRectReadOnly, event: Pick<PointerEvent, "clientX" | "clientY">) {
  return [
    clamp((event.clientX - rect.left) / (rect.width || 1)),
    clamp((event.clientY - rect.top) / (rect.height || 1)),
  ] as const;
}

export function useResinSurface<T extends HTMLElement>(
  ref: RefObject<T | null>,
  options: ResinSurfaceOptions,
) {
  const [element, setElement] = useState<T | null>(null);
  const [activeMode, setActiveMode] = useState<ResinMode>("css");
  const [transform, setTransform] = useState<string>();
  const view = element?.ownerDocument.defaultView ?? null;
  const reduced = usePrefersReducedMotion(view);
  const live = useRef<Binding | null>(null);
  const held = useRef<HeldPointer | null>(null);
  const latest = useRef(options);

  useEffect(() => {
    if (element !== ref.current) setElement(ref.current);
  });

  const { material, radius, disabled } = options;
  const [red, green, blue] = options.core ?? [];
  const [dockX, dockY] = options.dockOffset ?? [];
  useEffect(() => {
    latest.current = {
      ...latest.current,
      material,
      radius,
      disabled,
      core:
        red === undefined || green === undefined || blue === undefined
          ? undefined
          : [red, green, blue],
    };
    if (disabled) held.current?.stop();
    if (live.current) {
      live.current.surface.configure(latest.current);
      live.current.invalidate();
    }
  }, [material, radius, disabled, red, green, blue]);

  useEffect(() => {
    latest.current = {
      ...latest.current,
      dockOffset: dockX === undefined || dockY === undefined ? undefined : [dockX, dockY],
    };
    if (live.current) {
      // Avoid full updateLayers() churn during per-frame dock motion.
      live.current.surface.configure(latest.current);
      live.current.surface.syncRect();
      live.current.wake();
    }
  }, [dockX, dockY]);

  useEffect(() => {
    if (!element) return;
    const previousMode = element.getAttribute("data-kb-resin-mode");
    function mode(value: ResinMode) {
      element?.setAttribute("data-kb-resin-mode", value);
      setActiveMode(value);
      if (value === "css") {
        held.current?.stop();
        setTransform(undefined);
      }
    }
    mode("css");
    const motion = view?.matchMedia?.("(prefers-reduced-motion: reduce)");
    const colors = view?.matchMedia?.("(forced-colors: active)");
    let registration: ReturnType<typeof registerSurface>;
    const sync = () => {
      if (motion?.matches || colors?.matches || usesCssRenderer(element)) {
        if (!registration) return;
        registration.dispose();
        registration = undefined;
        live.current = null;
        mode("css");
      } else if (!registration) {
        const surface = createSurface(element, latest.current, setTransform);
        registration = registerSurface(surface, mode);
        if (registration)
          live.current = { surface, wake: registration.wake, invalidate: registration.invalidate };
      }
    };
    let observer: MutationObserver | undefined;
    if (view && !reduced) {
      const ancestors = new Set<Node>();
      const watch = (observer: MutationObserver) => {
        observer.disconnect();
        ancestors.clear();
        for (let node: Element | null = element; node; node = node.parentElement) {
          ancestors.add(node);
          observer.observe(node, { attributeFilter: ["data-kb-renderer"], childList: true });
        }
        // A detached host can reconnect anywhere in the document.
        if (!element.isConnected)
          observer.observe(element.ownerDocument, { childList: true, subtree: true });
      };
      observer = new view.MutationObserver((records, observer) => {
        const moved = records.some(
          (record) =>
            Array.from(record.removedNodes).some((node) => ancestors.has(node)) ||
            Array.from(record.addedNodes).some((node) => node.contains(element)),
        );
        if (moved) watch(observer);
        if (moved || records.some((record) => record.type === "attributes")) sync();
      });
      watch(observer);
      sync();
    }
    return () => {
      observer?.disconnect();
      held.current?.stop();
      live.current = null;
      registration?.dispose();
      if (previousMode === null) element.removeAttribute("data-kb-resin-mode");
      else element.setAttribute("data-kb-resin-mode", previousMode);
    };
  }, [element, reduced, view]);

  function interactive() {
    const binding = live.current;
    if (
      binding?.surface.mode !== "webgl" ||
      options.disabled ||
      isDisabled(binding.surface.element)
    )
      return null;
    return binding;
  }

  const handlers = {
    onPointerEnter(event) {
      const binding = interactive();
      if (!binding || event.pointerType === "touch" || held.current) return;
      const point = position(binding.surface.rect, event);
      binding.surface.pointer(point, true, false);
      binding.surface.wave(point, 0.18);
      binding.wake();
    },
    onPointerMove(event) {
      const binding = interactive();
      if (!binding || event.pointerType === "touch" || held.current) return;
      binding.surface.pointer(position(binding.surface.rect, event), true, false);
      binding.wake();
    },
    onPointerLeave(event) {
      const binding = interactive();
      if (!binding || event.pointerType === "touch" || held.current) return;
      binding.surface.pointer(center, false, false);
      binding.surface.wave(position(binding.surface.rect, event), 0.12);
      binding.wake();
    },
    onPointerDown(event) {
      const binding = interactive();
      if (!binding || !view || held.current || !event.isPrimary || event.button !== 0) return;
      const { surface, wake } = binding;
      const point = position(surface.rect, event);
      const id = event.pointerId;
      const started = event.timeStamp;
      const pointInside = (pointer: PointerEvent) =>
        hitTest(surface.rect, pointer.clientX, pointer.clientY);
      const disabledChanges = new view.MutationObserver(() => {
        if (isDisabled(surface.element)) blur();
      });
      function move(pointer: PointerEvent) {
        const current = held.current;
        if (current?.id !== pointer.pointerId) return;
        if (isDisabled(surface.element)) return blur();
        const inside = pointInside(pointer);
        const at = position(surface.rect, pointer);
        surface.pointer(at, inside, inside);
        if (inside && pointer.timeStamp - current.lastWake >= 240) {
          current.lastWake = pointer.timeStamp;
          surface.wave(at, 0.14);
        }
        wake();
      }
      function finish(pointer: PointerEvent) {
        if (held.current?.id !== pointer.pointerId) return;
        if (isDisabled(surface.element)) return blur();
        stop();
        const at = position(surface.rect, pointer);
        const withinTarget = pointer.type === "pointerup" && pointInside(pointer);
        surface.pointer(at, withinTarget && pointer.pointerType !== "touch", false);
        if (withinTarget) surface.wave(at, pointer.timeStamp - started < 220 ? 0.82 : 0.36);
        wake();
      }
      function stop() {
        held.current = null;
        disabledChanges.disconnect();
        view?.removeEventListener("pointermove", move, true);
        view?.removeEventListener("pointerup", finish, true);
        view?.removeEventListener("pointercancel", finish, true);
        view?.removeEventListener("blur", blur);
      }
      function blur() {
        stop();
        surface.pointer(center, false, false);
        wake();
      }
      held.current = { id, lastWake: started, stop };
      disabledChanges.observe(surface.element, {
        attributeFilter: ["disabled", "aria-disabled", "data-disabled"],
      });
      for (let parent = surface.element.parentElement; parent; parent = parent.parentElement) {
        if (parent.matches("fieldset"))
          disabledChanges.observe(parent, { attributeFilter: ["disabled"] });
      }
      view.addEventListener("pointermove", move, { capture: true, passive: true });
      view.addEventListener("pointerup", finish, true);
      view.addEventListener("pointercancel", finish, true);
      view.addEventListener("blur", blur);
      surface.pointer(point, true, true);
      surface.wave(point, 0.22);
      wake();
    },
    onFocus() {
      const binding = interactive();
      binding?.surface.focus(true);
      binding?.wake();
    },
    onBlur(event) {
      if (event.relatedTarget && event.currentTarget.contains(event.relatedTarget)) return;
      const binding = live.current;
      binding?.surface.focus(false);
      binding?.wake();
    },
  } satisfies DOMAttributes<T>;

  const labelStyle: CSSProperties = activeMode === "webgl" && transform ? { transform } : {};
  return { labelStyle, handlers, activeMode };
}
