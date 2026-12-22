import { usePrefersReducedMotion } from "@kb.ui/react/motion";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

export interface SceneView {
  /** Runs while on screen. `still` means nothing may keep moving. */
  frame(seconds: number, still: boolean): void;
  resize?(width: number, height: number): void;
  dispose?(): void;
}

export interface SceneProps {
  /** Builds the renderer once; throw or return null to show the flat picture. */
  setup: (canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) => SceneView | null;
  /** Complete picture for no WebGL, forced colours or flat mode. Required on purpose. */
  flat: ReactNode;
  className?: string;
}

/** Page-level floors, so every scene can be reviewed flat and still. */
export const FloorContext = createContext({ flat: false, still: false });

const forced = "(forced-colors: active)";
export function useForcedColors() {
  return useSyncExternalStore(
    (notify) => {
      const query = matchMedia(forced);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => matchMedia(forced).matches,
    () => false,
  );
}

export function useStill() {
  const reduced = usePrefersReducedMotion();
  return useContext(FloorContext).still || reduced;
}

export function useFlat() {
  const forcedColors = useForcedColors();
  return useContext(FloorContext).flat || forcedColors;
}

/** Hosts one rendered material. The flat picture is part of the contract, not an extra. */
export function Scene({ setup, flat, className }: SceneProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useStill();
  const stillRef = useRef(still);
  stillRef.current = still;
  const showFlat = useFlat();
  const [failed, setFailed] = useState(false);
  const setupRef = useRef(setup);
  const mode = showFlat || failed ? "flat" : "live";

  useEffect(() => {
    const element = canvas.current;
    if (mode === "flat" || !element) return;
    let view: SceneView | null = null;
    let request = 0;
    let visible = false;
    let last = performance.now();
    try {
      const gl = element.getContext("webgl2", {
        antialias: false,
        alpha: false,
        powerPreference: "high-performance",
        preserveDrawingBuffer: true,
      });
      if (!gl?.getExtension("EXT_color_buffer_float"))
        throw new Error("WebGL 2 float targets missing");
      view = setupRef.current(element, gl);
    } catch (error) {
      console.warn("Scene fell back to its flat picture:", error);
    }
    if (!view) {
      setFailed(true);
      return;
    }
    const live = view;
    const tick = (now: number) => {
      const seconds = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (visible) live.frame(seconds, stillRef.current);
      request = requestAnimationFrame(tick);
    };
    const size = new ResizeObserver(() => live.resize?.(element.clientWidth, element.clientHeight));
    const sight = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
    });
    const lost = (event: Event) => {
      event.preventDefault();
      setFailed(true);
    };
    size.observe(element);
    sight.observe(element);
    element.addEventListener("webglcontextlost", lost);
    request = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(request);
      size.disconnect();
      sight.disconnect();
      element.removeEventListener("webglcontextlost", lost);
      live.dispose?.();
    };
  }, [mode]);

  return (
    <div
      className={["x-scene", className].filter(Boolean).join(" ")}
      data-mode={mode}
      aria-hidden="true"
    >
      {mode === "live" ? <canvas ref={canvas} /> : flat}
    </div>
  );
}
