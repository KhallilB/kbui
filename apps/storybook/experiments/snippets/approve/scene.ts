import { advanceSprings } from "@kb.ui/react/motion";
import { clamp } from "../../kit/math";
import type { SceneView } from "../../kit/Scene";
import { createMaterial, oklch, spring } from "../material";
import { drawPicture, type Picture } from "./pixels";
import resin from "./resin.frag?raw";

/** Dye for something you can take back, and for something you cannot. */
const DYES = {
  safe: [oklch(0.46, 0.17, 262), oklch(0.8, 0.11, 248)],
  final: [oklch(0.45, 0.17, 27), oklch(0.78, 0.13, 42)],
};
const HOME = -0.34;

export interface Block {
  picture: Picture;
  final: boolean;
  /** 0 to 1, read every frame. */
  held: { current: number };
  approved: boolean;
  /** Printed inside the block once approved. */
  label: string;
}

export function createBlock(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  block: Block,
  stage: () => HTMLElement | null,
): SceneView {
  const view = createMaterial(canvas, gl, resin, { grain: 0.01, hold: 48, blend: 0.3 });
  const pixels = document.createElement("canvas");
  pixels.width = pixels.height = 16;
  const words = document.createElement("canvas");
  words.width = 1024;
  words.height = 128;
  let shown: Picture | "" = "";
  let printed = "";
  const show = (picture: Picture) => {
    shown = picture;
    drawPicture(pixels, picture);
    view.picture("uSpr", pixels, false);
  };
  const print = (label: string) => {
    const pen = words.getContext("2d");
    if (!pen) return;
    printed = label;
    pen.fillStyle = "#000";
    pen.fillRect(0, 0, 1024, 128);
    pen.fillStyle = "#fff";
    pen.textBaseline = "middle";
    pen.font = "600 84px Recursive, system-ui, sans-serif";
    pen.fillText(label, 6, 66);
    view.picture("uTxt", words);
  };
  show(block.picture);
  print(block.label);

  const fill = spring(block.approved ? 1 : 0, 6);
  const dip = spring(0, 13.25, 0.55);
  const turn = spring(HOME, 9, 0.8);
  const swing = spring(0, 10, 0.86);
  const label = spring(block.approved ? 1 : 0, 5);
  const [body, film] = DYES[block.final ? "final" : "safe"].map((color) =>
    color.map((part) => spring(part, 8)),
  );
  const springs = [fill, dip, turn, swing, label, ...body, ...film];
  let wasApproved = block.approved;
  let wasHeld = 0;
  let clock = 0;
  let grip: { x: number; at: number } | null = null;

  const move = (event: PointerEvent) => {
    const box = stage()?.getBoundingClientRect();
    if (!box) return;
    if (grip) turn.target = clamp(grip.at + (event.clientX - grip.x) * 0.005, -1.1, 1.1);
    else if (event.pointerType === "mouse")
      turn.target =
        HOME + clamp((event.clientX - box.left - box.width / 2) / box.width, -0.8, 0.8) * 0.3;
  };
  const down = (event: PointerEvent) => {
    if (stage()?.contains(event.target as Node)) grip = { x: event.clientX, at: turn.x };
  };
  const up = () => {
    grip = null;
    turn.target = HOME;
  };
  const section = canvas.closest("section");
  section?.addEventListener("pointermove", move);
  section?.addEventListener("pointerdown", down);
  addEventListener("pointerup", up);
  addEventListener("pointercancel", up);

  return {
    resize: view.resize,
    dispose() {
      section?.removeEventListener("pointermove", move);
      section?.removeEventListener("pointerdown", down);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    },
    frame(seconds, still) {
      view.still = still;
      const box = canvas.getBoundingClientRect();
      const place = stage()?.getBoundingClientRect();
      if (!place || !box.width) return;
      if (block.picture !== shown) {
        if (still) {
          show(block.picture);
          fill.x = fill.target = block.approved ? 1 : 0;
        } else {
          // Turn away with the old request, come back round with the new one.
          swing.target = Math.PI / 2;
          if (swing.x > Math.PI / 2 - 0.25) {
            show(block.picture);
            swing.x = -Math.PI / 2 + 0.2;
            swing.target = 0;
            fill.x = fill.target = block.approved ? 1 : 0;
            fill.v = 0;
            wasApproved = block.approved;
            DYES[block.final ? "final" : "safe"].flat().forEach((part, i) => {
              [...body, ...film][i].x = part;
            });
          }
        }
      }
      const same = block.picture === shown;
      if (same) {
        if (block.approved && !wasApproved) dip.v = 2.1;
        wasApproved = block.approved;
        const held = block.held.current;
        fill.target = block.approved ? 1 : held * 0.94;
        label.target = block.approved && swing.target === 0 ? 1 : 0;
        if (block.approved && block.label !== printed) print(block.label);
        dip.target = held > wasHeld && !block.approved ? 0.05 : 0;
        wasHeld = held;
        DYES[block.final ? "final" : "safe"].flat().forEach((part, i) => {
          [...body, ...film][i].target = part;
        });
      } else label.target = 0;
      const moving = advanceSprings(springs, seconds, still) || Boolean(grip);
      if (moving) clock += seconds;
      view.blend = Math.min(1, 0.3 + (Math.abs(swing.v) + Math.abs(turn.v)) * 0.16);
      const scale = view.scale;
      const size = Math.min(place.width / 3.1, place.height / 1.84);
      view.draw(moving, seconds, {
        uV: [
          (place.left - box.left + place.width / 2) * scale,
          (box.bottom - place.bottom + place.height * 0.48) * scale,
          size * scale,
        ],
        uMv: moving ? 1 : 0,
        uF: clamp(fill.x),
        uFt: clock,
        uYaw: turn.x + swing.x,
        uPit: -dip.x * 0.5,
        uBob: 0,
        uSq: 0,
        uHit: 0,
        uLab: clamp(label.x),
        uBody: body.map((part) => part.x),
        uFilm: film.map((part) => part.x),
      });
    },
  };
}
