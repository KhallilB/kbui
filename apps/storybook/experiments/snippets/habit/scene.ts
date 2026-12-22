import { advanceSprings } from "@kb.ui/react/motion";
import { clamp, linear, mix } from "../../kit/math";
import type { SceneView } from "../../kit/Scene";
import { createMaterial, spring } from "../material";
import bowl from "./bowl.frag?raw";

/** Clay, iron speckle, glaze where it is thin, and where it pools. */
export const WARE = {
  celadon: { clay: "#8f7a63", iron: 1, thin: "#b9cfb4", deep: "#587f6d", tile: "#8fbaa2" },
  amber: { clay: "#ece6da", iron: 0.04, thin: "#dcc37a", deep: "#8a6420", tile: "#cfa94f" },
  plum: { clay: "#ad5730", iron: 0.35, thin: "#a9545c", deep: "#3f0f1b", tile: "#c97f80" },
} as const;
export type Ware = keyof typeof WARE;

export interface Pot {
  ware: Ware;
  share: number;
  mends: number;
  weeks: readonly number[];
  /** Counts each "done today", which sends the bowl back through the kiln. */
  firings: number;
}

export function createBowl(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  pot: Pot,
  stage: () => HTMLElement | null,
): SceneView {
  const view = createMaterial(canvas, gl, bowl, { maxScale: 1.75, grain: 0.011, hold: 56 });
  // Glaze is thick as honey: it takes a few seconds to creep down.
  const share = spring(pot.share, 1.7);
  const mends = [0, 1, 2, 3].map((i) => spring(pot.mends > i ? 1 : 0, 2.4));
  const bends = [0, 1, 2].map((i) => spring(pot.weeks[i] ?? 0, 2));
  const light = spring(0, 7);
  const iron = spring(WARE[pot.ware].iron, 5);
  const colors = (["clay", "thin", "deep"] as const).map((part) =>
    linear(WARE[pot.ware][part]).map((channel) => spring(channel, 5)),
  );
  const springs = [share, ...mends, ...bends, light, iron, ...colors.flat()];
  let firings = pot.firings;
  let fire = 1;
  let turn = 0.35;
  let spin = 0;
  let size = 250;
  let grip: { x: number; time: number } | null = null;

  const section = canvas.closest("section");
  const down = (event: PointerEvent) => {
    if (!stage()?.contains(event.target as Node)) return;
    grip = { x: event.clientX, time: event.timeStamp };
    spin = 0;
  };
  const move = (event: PointerEvent) => {
    if (grip) {
      const travel = (event.clientX - grip.x) / size;
      const seconds = Math.max(4, event.timeStamp - grip.time) / 1000;
      turn += travel;
      spin = mix(spin, travel / seconds, 0.35);
      grip = { x: event.clientX, time: event.timeStamp };
      view.wake();
    } else if (event.pointerType === "mouse")
      light.target = (event.clientX / innerWidth - 0.5) * 1.1;
  };
  const up = (event: PointerEvent) => {
    if (grip && event.timeStamp - grip.time > 90) spin = 0;
    grip = null;
  };
  section?.addEventListener("pointerdown", down);
  section?.addEventListener("pointermove", move);
  addEventListener("pointerup", up);
  addEventListener("pointercancel", up);

  return {
    resize: view.resize,
    dispose() {
      section?.removeEventListener("pointerdown", down);
      section?.removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    },
    frame(seconds, still) {
      view.still = still;
      const box = canvas.getBoundingClientRect();
      const place = stage()?.getBoundingClientRect();
      if (!place || !box.width) return;
      if (pot.firings !== firings) {
        firings = pot.firings;
        fire = still ? 1 : 0;
      }
      if (fire < 1) fire = Math.min(1, fire + seconds / 3.4);
      if (still) spin = 0;
      if (!grip && spin) {
        turn += spin * seconds;
        spin *= Math.exp(-1.7 * seconds);
        if (Math.abs(spin) < 0.01) spin = 0;
      }
      share.target = pot.share;
      for (const [i, mend] of mends.entries()) mend.target = pot.mends > i ? 1 : 0;
      for (const [i, bend] of bends.entries()) bend.target = pot.weeks[i] ?? 0;
      const ware = WARE[pot.ware];
      iron.target = ware.iron;
      (["clay", "thin", "deep"] as const).forEach((part, i) => {
        linear(ware[part]).forEach((channel, j) => {
          colors[i][j].target = channel;
        });
      });
      const moving =
        advanceSprings(springs, seconds, still) || fire < 1 || Boolean(grip) || spin !== 0;
      const heat = Math.min(1, fire / 0.24) * (1 - clamp((fire - 0.3) / 0.7)) ** 1.6;
      const scale = view.scale;
      size = Math.min(place.width / 3.1, place.height / 1.95);
      const filled = clamp(share.x);
      view.draw(moving, seconds, {
        uV: [
          (place.left - box.left + place.width * 0.585) * scale,
          (box.bottom - place.bottom + place.height * 0.5) * scale,
          size * scale,
        ],
        uMv: moving ? 1 : 0,
        uRot: turn,
        uMelt: 1,
        uRaw: 1,
        uHeat: 0.74 * heat,
        // Starts as a band under the rim and reaches the foot on day 28.
        uEdge: mix(0.86, 0.2, filled),
        uRun: 0.25 + 0.75 * filled,
        uGloss: 0.35 + 0.65 * filled,
        uSl: 0,
        uCz: clamp(filled * 1.15),
        uLight: light.x,
        uIron: iron.x,
        uBody: colors[0].map((channel) => channel.x),
        uThin: colors[1].map((channel) => channel.x),
        uDeep: colors[2].map((channel) => channel.x),
        uBend: bends.map((bend) => bend.x * bend.x),
        uK: mends.map((mend) => mend.x),
      });
    },
  };
}
