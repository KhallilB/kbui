import { BLEED, createRenderer, type ResinClip, type ResinPaint } from "./renderer";
import type { ResinMode, Surface } from "./surface";

type Plane = "base" | "overlay";
type View = Window & typeof globalThis;
interface Layer {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  host: HTMLElement;
  painted?: string;
  remove: () => void;
}
interface Registration {
  surface: Surface;
  onMode: (mode: ResinMode) => void;
  plane: Plane;
  intersects: boolean;
  host: HTMLElement;
  enabled: boolean;
  clip?: ResinClip | undefined;
}

const compositors = new WeakMap<Document, ReturnType<typeof createCompositor>>();

function makeLayer(host: HTMLElement, plane: Plane): Layer | null {
  const document = host.ownerDocument;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.setAttribute("data-kb-resin-compositor", plane);
  Object.assign(canvas.style, {
    ...(plane === "base"
      ? { position: "fixed" }
      : { position: "absolute", inset: "0", width: "100%", height: "100%" }),
    pointerEvents: "none",
    // Overlay entrance rules match every child; fading the paint would blink its controls.
    animation: "none",
    zIndex: plane === "base" ? "0" : "-1",
  });
  const context = canvas.getContext("2d");
  if (!context) return null;
  const restore: (() => void)[] = [];
  if (plane === "overlay") {
    const position = document.defaultView?.getComputedStyle(host).position;
    if (!position || position === "static") setHostStyle("position", "relative");
    setHostStyle("isolation", "isolate");
  }

  function setHostStyle(property: string, value: string) {
    const previous = host.style.getPropertyValue(property);
    const priority = host.style.getPropertyPriority(property);
    host.style.setProperty(property, value);
    restore.push(() => {
      if (host.style.getPropertyValue(property) === value) {
        host.style.setProperty(property, previous, priority);
      }
    });
  }

  host.prepend(canvas);
  return {
    canvas,
    context,
    host,
    remove() {
      canvas.remove();
      for (const reset of restore) reset();
    },
  };
}

function sizeCanvas(canvas: HTMLCanvasElement, width: number, height: number) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
}

// Whole device pixels at common scales (1.25 * 20 = 25), so the copy is never resampled.
const GRID = 20;

/** Viewport box around every painted surface, rounded out to the grid; empty when none paint. */
function coverage(view: View, rects: readonly DOMRectReadOnly[]) {
  let [left, top, right, bottom] = [view.innerWidth, view.innerHeight, 0, 0];
  const before = (edge: number) => Math.max(0, Math.floor((edge - BLEED) / GRID) * GRID);
  const after = (edge: number) => Math.ceil((edge + BLEED) / GRID) * GRID;
  for (const rect of rects) {
    left = Math.min(left, before(rect.left));
    top = Math.min(top, before(rect.top));
    right = Math.max(right, Math.min(view.innerWidth, after(rect.right)));
    bottom = Math.max(bottom, Math.min(view.innerHeight, after(rect.bottom)));
  }
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

const LAYER_PROPERTIES =
  /^(transform|translate|rotate|scale|perspective|opacity|filter|backdrop-?filter|transform-?style|offset-?path|clip-?path|mask(-?image)?|mix-?blend-?mode|isolation|position|z-?index|contain|view-?transition-?name)$/i;

/** Whether an ancestor paints its whole subtree at or above the base canvas. */
function liftsSubtree(element: HTMLElement, style: CSSStyleDeclaration) {
  return (
    Boolean(style.position && style.position !== "static") ||
    /paint|layout|strict|content/.test(style.contain) ||
    /auto|hidden/.test(style.contentVisibility) ||
    Boolean(style.viewTransitionName && style.viewTransitionName !== "none") ||
    style.transformStyle === "preserve-3d" ||
    Boolean(style.willChange?.split(/,\s*/).some((name) => LAYER_PROPERTIES.test(name))) ||
    // A filling animation keeps its stacking context after computed styles return to rest.
    Boolean(
      element
        .getAnimations?.()
        .some(({ effect }) =>
          (effect as KeyframeEffect | null)
            ?.getKeyframes?.()
            .some((keyframe) => Object.keys(keyframe).some((name) => LAYER_PROPERTIES.test(name))),
        ),
    )
  );
}

function canPaintSurface(view: View, element: HTMLElement, host: HTMLElement, plane: Plane) {
  let covered = false;
  for (
    let parent = element.parentElement;
    parent && parent !== host;
    parent = parent.parentElement
  ) {
    const style = view.getComputedStyle(parent);
    if (style.display === "contents") continue;

    covered ||= [style.backgroundImage, style.backgroundColor].some(
      (value) =>
        value && value !== "none" && value !== "transparent" && value !== "rgba(0, 0, 0, 0)",
    );
    const layerEffect = [
      style.transform,
      style.translate,
      style.rotate,
      style.scale,
      style.perspective,
      style.filter,
      style.backdropFilter,
      style.offsetPath,
      style.clipPath,
      style.maskImage,
    ].some((value) => value && value !== "none");
    if (
      (covered && (plane === "overlay" || liftsSubtree(parent, style))) ||
      (style.zIndex && style.zIndex !== "auto") ||
      style.position === "fixed" ||
      style.position === "sticky" ||
      style.isolation === "isolate" ||
      (style.mixBlendMode && style.mixBlendMode !== "normal") ||
      Number(style.opacity || 1) < 1 ||
      layerEffect
    ) {
      return false;
    }
  }
  return true;
}

function measureClip(
  view: View,
  element: HTMLElement,
  host: HTMLElement,
  ancestors: Set<HTMLElement>,
): ResinClip {
  const clip = { left: 0, top: 0, right: view.innerWidth, bottom: view.innerHeight };
  let child = element;
  let style = view.getComputedStyle(child);
  while (child !== host) {
    const outOfFlow = style.position === "absolute" || style.position === "fixed";
    const parent = outOfFlow ? child.offsetParent : child.parentElement;
    if (!(parent instanceof view.HTMLElement) || parent === host || !host.contains(parent)) break;
    child = parent;
    style = view.getComputedStyle(parent);
    const clips = /^(auto|clip|hidden|scroll)$/;
    const clipX = clips.test(style.overflowX || style.overflow);
    const clipY = clips.test(style.overflowY || style.overflow);
    if ((!clipX && !clipY) || style.display === "contents" || style.display === "inline") continue;
    ancestors.add(parent);
    const bounds = parent.getBoundingClientRect();
    const scaleX = parent.offsetWidth ? bounds.width / parent.offsetWidth : 1;
    const scaleY = parent.offsetHeight ? bounds.height / parent.offsetHeight : 1;
    const left = bounds.left + parent.clientLeft * scaleX;
    const top = bounds.top + parent.clientTop * scaleY;
    if (clipX) {
      clip.left = Math.max(clip.left, left);
      clip.right = Math.min(clip.right, left + parent.clientWidth * scaleX);
    }
    if (clipY) {
      clip.top = Math.max(clip.top, top);
      clip.bottom = Math.min(clip.bottom, top + parent.clientHeight * scaleY);
    }
  }
  return clip;
}

function createCompositor(document: Document, view: View) {
  const entries = new Map<HTMLElement, Registration>();
  const layers = new Map<Plane, Layer>();
  const unavailablePlanes = new WeakSet<HTMLElement>();
  let backing: HTMLCanvasElement | undefined;
  let gl: WebGLRenderingContext | null = null;
  let renderer: ReturnType<typeof createRenderer> = null;
  let lost = false;
  let frame: number | undefined;
  let last: number | undefined;
  let dirty = true;

  function wake() {
    if (frame === undefined) frame = view.requestAnimationFrame(paint);
  }
  function invalidate() {
    dirty = true;
    wake();
  }
  function setMode(entry: Registration, mode: ResinMode) {
    if (entry.surface.mode === mode) return false;
    entry.surface.setMode(mode);
    entry.onMode(mode);
    return true;
  }
  function removeLayer(plane: Plane) {
    layers.get(plane)?.remove();
    layers.delete(plane);
  }
  function cancelFrame() {
    if (frame !== undefined) view.cancelAnimationFrame(frame);
    frame = undefined;
    last = undefined;
  }
  function contextLost(event: Event) {
    event.preventDefault();
    lost = true;
    renderer = null;
    cancelFrame();
    for (const entry of entries.values()) setMode(entry, "css");
    for (const plane of layers.keys()) removeLayer(plane);
  }
  function contextRestored() {
    lost = false;
    renderer = gl && createRenderer(gl);
    invalidate();
  }
  function ensureRenderer() {
    if (backing) return renderer;
    backing = document.createElement("canvas");
    backing.addEventListener("webglcontextlost", contextLost);
    backing.addEventListener("webglcontextrestored", contextRestored);
    gl = backing.getContext("webgl", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
    });
    renderer = gl && createRenderer(gl);
    return renderer;
  }

  const resize =
    typeof view.ResizeObserver === "function" ? new view.ResizeObserver(invalidate) : undefined;
  const clipResize =
    typeof view.ResizeObserver === "function" ? new view.ResizeObserver(invalidate) : undefined;
  let clipAncestors = new Set<HTMLElement>();
  const intersections =
    typeof view.IntersectionObserver === "function"
      ? new view.IntersectionObserver(
          (updates) => {
            for (const change of updates) {
              const entry = entries.get(change.target as HTMLElement);
              if (entry) entry.intersects = change.isIntersecting;
            }
            invalidate();
          },
          { rootMargin: `${BLEED}px` },
        )
      : undefined;
  const isCanvas = (node: Node) =>
    node instanceof view.HTMLElement && node.hasAttribute("data-kb-resin-compositor");
  const mutations = new view.MutationObserver((records) => {
    const affectsLayout = records.some(({ type, target, addedNodes, removedNodes }) => {
      if (isCanvas(target)) return false;
      if (type === "childList" && [...addedNodes, ...removedNodes].every(isCanvas)) return false;
      return ![...entries.keys()].some((element) => element !== target && element.contains(target));
    });
    if (affectsLayout) invalidate();
  });
  mutations.observe(document.documentElement, {
    attributes: true,
    childList: true,
    subtree: true,
    attributeFilter: [
      "data-kb-depth",
      "data-kb-overlay-surface",
      "data-theme",
      "data-kb-theme",
      "data-kb-scheme",
      "data-complete",
      "data-popup-open",
      "disabled",
      "data-disabled",
      "class",
      "style",
    ],
  });
  const scheme = view.matchMedia?.("(prefers-color-scheme: dark)");
  scheme?.addEventListener("change", invalidate);
  const forcedColors = view.matchMedia?.("(forced-colors: active)");
  forcedColors?.addEventListener("change", invalidate);
  const PROXIMITY_RANGE = 52;
  function updateProximity(event: PointerEvent) {
    if (event.pointerType === "touch") return;
    let changed = false;
    for (const entry of entries.values()) {
      if (entry.surface.mode !== "webgl" || !entry.intersects) continue;
      const { left, right, top, bottom } = entry.surface.rect;
      const dx = Math.max(left - event.clientX, 0, event.clientX - right);
      const dy = Math.max(top - event.clientY, 0, event.clientY - bottom);
      const dist = Math.hypot(dx, dy);
      const strength = dist < PROXIMITY_RANGE ? (1 - dist / PROXIMITY_RANGE) ** 2 : 0;
      if (entry.surface.proximity(strength)) changed = true;
    }
    if (changed) wake();
  }
  function clearProximity() {
    let changed = false;
    for (const entry of entries.values()) {
      if (entry.surface.proximity(0)) changed = true;
    }
    if (changed) wake();
  }
  view.addEventListener("pointermove", updateProximity, { passive: true });
  document.documentElement.addEventListener("pointerleave", clearProximity, { passive: true });
  view.addEventListener("scroll", invalidate, { capture: true, passive: true });
  view.addEventListener("resize", invalidate, { passive: true });
  document.addEventListener("transitionend", invalidate, true);
  document.addEventListener("animationend", invalidate, true);

  function updateLayers() {
    const wanted = new Map<Plane, HTMLElement>();
    const nextAncestors = new Set<HTMLElement>();
    for (const entry of entries.values()) {
      const element = entry.surface.element;
      const portal = element.closest<HTMLElement>("[data-kb-overlay-surface]");
      entry.plane = portal ? "overlay" : "base";
      entry.host = portal ?? document.body;
      entry.enabled =
        element.isConnected &&
        canPaintSurface(view, element, entry.host, entry.plane) &&
        entry.surface.measure(view.getComputedStyle(element));
      entry.clip = entry.enabled
        ? measureClip(view, element, entry.host, nextAncestors)
        : undefined;
      const current = wanted.get(entry.plane);
      if (
        entry.enabled &&
        (!current ||
          current.compareDocumentPosition(entry.host) & view.Node.DOCUMENT_POSITION_FOLLOWING)
      ) {
        wanted.set(entry.plane, entry.host);
      }
    }
    for (const ancestor of clipAncestors) {
      if (!nextAncestors.has(ancestor)) clipResize?.unobserve(ancestor);
    }
    for (const ancestor of nextAncestors) {
      if (!clipAncestors.has(ancestor)) clipResize?.observe(ancestor);
    }
    clipAncestors = nextAncestors;
    for (const [plane, layer] of layers) {
      if (wanted.get(plane) !== layer.host) removeLayer(plane);
    }
    if (wanted.size && !lost && ensureRenderer()) {
      for (const [plane, host] of wanted) {
        if (layers.has(plane) || unavailablePlanes.has(host)) continue;
        const layer = makeLayer(host, plane);
        if (layer) layers.set(plane, layer);
        else unavailablePlanes.add(host);
      }
    }
    for (const entry of entries.values()) {
      const mode = entry.enabled && layers.get(entry.plane)?.host === entry.host ? "webgl" : "css";
      if (setMode(entry, mode) && mode === "webgl") {
        entry.surface.measure(view.getComputedStyle(entry.surface.element));
      }
    }
  }

  function paint(now: number) {
    frame = undefined;
    const seconds = last === undefined ? 0 : Math.max(0, (now - last) / 1000);
    last = now;
    if (dirty) {
      dirty = false;
      updateLayers();
    }
    if (!renderer || !backing || !layers.size) {
      last = undefined;
      return;
    }
    const pixelRatio = Math.min(view.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(view.innerWidth * pixelRatio));
    const height = Math.max(1, Math.round(view.innerHeight * pixelRatio));
    sizeCanvas(backing, width, height);
    let moving = false;
    for (const [plane, layer] of layers) {
      const overlayAnimating =
        plane === "overlay" &&
        Boolean(
          layer.host.getAnimations?.().some((animation) => animation.playState === "running"),
        );
      if (overlayAnimating) moving = true;
      const paints: [ResinPaint, ResinClip | undefined][] = [];
      for (const { surface, plane: target, intersects, clip } of entries.values()) {
        if (plane !== target || surface.mode !== "webgl") continue;
        if (overlayAnimating) surface.measure(view.getComputedStyle(surface.element));
        const { rect } = surface;
        const visible =
          intersects &&
          rect.width > 0 &&
          rect.height > 0 &&
          rect.right + BLEED > 0 &&
          rect.bottom + BLEED > 0 &&
          rect.left - BLEED < view.innerWidth &&
          rect.top - BLEED < view.innerHeight;
        moving = surface.step(seconds, visible) || moving;
        if (visible) paints.push([surface.paint(), clip]);
      }
      // A canvas costs its whole size per repaint without a GPU, so base covers only its surfaces.
      const area =
        plane === "overlay"
          ? layer.canvas.getBoundingClientRect()
          : coverage(
              view,
              paints.map(([{ rect }]) => rect),
            );
      const { left, top } = area;
      const painted = JSON.stringify([width, height, pixelRatio, area, paints]);
      if (layer.painted === painted) continue;
      layer.painted = painted;
      const layerWidth = Math.max(1, Math.round(area.width * pixelRatio));
      const layerHeight = Math.max(1, Math.round(area.height * pixelRatio));
      sizeCanvas(layer.canvas, layerWidth, layerHeight);
      if (plane === "base") {
        Object.assign(layer.canvas.style, {
          left: `${left}px`,
          top: `${top}px`,
          width: `${area.width}px`,
          height: `${area.height}px`,
        });
      }
      renderer.clear();
      for (const [paint, clip] of paints) renderer.draw(paint, width, height, pixelRatio, clip);
      layer.context.clearRect(0, 0, layerWidth, layerHeight);
      layer.context.drawImage(backing, -left * pixelRatio, -top * pixelRatio);
    }
    if (moving) wake();
    else last = undefined;
  }

  return {
    register(surface: Surface, onMode: Registration["onMode"]) {
      const { element } = surface;
      const portal = element.closest<HTMLElement>("[data-kb-overlay-surface]");
      const plane = portal ? "overlay" : "base";
      entries.set(element, {
        surface,
        onMode,
        plane,
        host: portal ?? document.body,
        intersects: true,
        enabled: false,
      });
      resize?.observe(element);
      intersections?.observe(element);
      invalidate();
      return () => {
        resize?.unobserve(element);
        intersections?.unobserve(element);
        entries.delete(element);
        for (const [plane, layer] of layers) {
          if (![...entries.values()].some((entry) => entry.host === layer.host)) removeLayer(plane);
        }
        if (entries.size) {
          invalidate();
          return;
        }
        cancelFrame();
        mutations.disconnect();
        resize?.disconnect();
        clipResize?.disconnect();
        intersections?.disconnect();
        scheme?.removeEventListener("change", invalidate);
        forcedColors?.removeEventListener("change", invalidate);
        view.removeEventListener("pointermove", updateProximity);
        document.documentElement.removeEventListener("pointerleave", clearProximity);
        view.removeEventListener("scroll", invalidate, true);
        view.removeEventListener("resize", invalidate);
        document.removeEventListener("transitionend", invalidate, true);
        document.removeEventListener("animationend", invalidate, true);
        backing?.removeEventListener("webglcontextlost", contextLost);
        backing?.removeEventListener("webglcontextrestored", contextRestored);
        renderer?.dispose();
        gl?.getExtension("WEBGL_lose_context")?.loseContext();
        compositors.delete(document);
      };
    },
    wake,
    invalidate,
  };
}

export function usesCssRenderer(element: Element) {
  return (
    element
      .closest('[data-kb-renderer="css"],[data-kb-renderer="auto"]')
      ?.getAttribute("data-kb-renderer") === "css"
  );
}

export function registerSurface(surface: Surface, onMode: Registration["onMode"]) {
  const document = surface.element.ownerDocument;
  const view = document.defaultView;
  if (!view) return undefined;
  let compositor = compositors.get(document);
  if (!compositor) {
    compositor = createCompositor(document, view);
    compositors.set(document, compositor);
  }
  return {
    wake: compositor.wake,
    invalidate: compositor.invalidate,
    dispose: compositor.register(surface, onMode),
  };
}
