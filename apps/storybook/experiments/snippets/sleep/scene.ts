import { advanceSprings } from "@kb.ui/react/motion";
import { clamp, linear, mix } from "../../kit/math";
import type { SceneView } from "../../kit/Scene";
import { createMaterial, spring } from "../material";
import deck from "./deck.frag?raw";
import type { Sound } from "./sound";
import { pathFor, reach, SUPPLY } from "./tape";
import { HUB, radiusOf, SPEED, wind } from "./timer";

/** Brown oxide, honey acetate and black-backed tape, each with its own leader. */
export const TAPES: Record<Sound, { stock: string; lead: string; gloss: number }> = {
  rain: { stock: "#573526", lead: "#b9cdd2", gloss: 0.95 },
  fan: { stock: "#2b2826", lead: "#e0b23c", gloss: 0.55 },
  sea: { stock: "#b07a3a", lead: "#efe6d0", gloss: 1.25 },
};
/** Order of the three boxes, matching the colours the shader gives them. */
export const SOUNDS: Sound[] = ["rain", "fan", "sea"];

const PITCH = (47 * Math.PI) / 180;
const [COS, SIN] = [Math.cos(PITCH), Math.sin(PITCH)];
const DISTANCE = 96;
const LOOK_AT = [0.2, 1];
const TURN = Math.PI * 2;
const BANDS = 24;

export interface Machine {
  sound: Sound;
  minutes: number;
  playing: boolean;
  pressed: boolean;
  /** Minutes still to play; equal to `minutes` while stopped. */
  left: () => number;
  onWind: (minutes: number) => void;
}
export interface Places {
  room: HTMLElement | null;
  stage: HTMLElement | null;
  reel: HTMLElement | null;
  strip: HTMLElement | null;
  rack: HTMLElement | null;
  boxes: readonly (HTMLElement | null)[];
  ruler: HTMLElement | null;
  button: HTMLElement | null;
}

export function createDeck(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  machine: Machine,
  places: Places,
): SceneView {
  const view = createMaterial(canvas, gl, deck, { maxScale: 1.6, grain: 0.01, hold: 56 });
  const tape = TAPES[machine.sound];
  const supply = spring(radiusOf(machine.left()), 6);
  const takeUp = spring(radiusOf(machine.minutes - machine.left()), 6);
  const arm = spring(0, 14, 0.32);
  const pinch = spring(0, 24, 0.7);
  const key = spring(0, 30, 0.62);
  const lit = spring(0, 9);
  const nudge = spring(0, 12, 0.6);
  const gloss = spring(tape.gloss, 7);
  const chosen = SOUNDS.map((sound) => spring(sound === machine.sound ? 1 : 0, 17, 0.75));
  const stock = linear(tape.stock).map((channel) => spring(channel, 7));
  const lead = linear(tape.lead).map((channel) => spring(channel, 7));
  const springs = [
    ...[supply, takeUp, arm, pinch, key, lit, nudge, gloss],
    ...[...chosen, ...stock, ...lead],
  ];
  let moved = 0;
  let speed = 0;
  let [turnA, turnB, spinning] = [0.4, 0.9, 0];
  let run = 0;
  let focus = 1;
  let origin = [0, 0];
  let hand: { angle: number; time: number; from: number; total: number } | null = null;

  /** Direction of the pointer from the middle of the full reel, on its top face. */
  const angleOf = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    const x = (event.clientX - box.left - origin[0]) / focus;
    const y = -(event.clientY - box.top - origin[1]) / focus;
    const [dy, dz] = [COS + y * SIN, -SIN + y * COS];
    const reach = (1.4 - SIN * DISTANCE) / dz;
    return Math.atan2(
      LOOK_AT[1] - COS * DISTANCE + dy * reach - SUPPLY[1],
      LOOK_AT[0] + x * reach - SUPPLY[0],
    );
  };
  const down = (event: PointerEvent) => {
    const { reel } = places;
    if (!reel?.contains(event.target as Node)) return;
    reel.setPointerCapture(event.pointerId);
    hand = { angle: angleOf(event), time: event.timeStamp, from: machine.minutes, total: 0 };
    spinning = 0;
    view.wake();
  };
  const move = (event: PointerEvent) => {
    if (!hand) return;
    const angle = angleOf(event);
    const by = ((angle - hand.angle + Math.PI * 3) % TURN) - Math.PI;
    const seconds = Math.max(4, event.timeStamp - hand.time) / 1000;
    arm.v += clamp((by / seconds - spinning) * 0.1, -2.2, 2.2);
    spinning = mix(spinning, by / seconds, 0.5);
    hand = { ...hand, angle, time: event.timeStamp, total: hand.total + by };
    turnA += by;
    // Clockwise winds more on, the way a kitchen timer does.
    machine.onWind(wind(hand.from, -hand.total));
    view.wake();
  };
  const up = () => {
    if (!hand) return;
    hand = null;
    arm.v -= clamp(spinning * 0.8, -4, 4);
  };
  const section = canvas.closest("section");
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
      const { room, stage, reel, strip, rack, boxes, ruler, button } = places;
      if (!room || !stage || !reel || !strip || !rack || !ruler || !button) return;
      const box = canvas.getBoundingClientRect();
      if (!box.width) return;

      // Standing reels step on each minute instead of creeping.
      const left = still ? Math.ceil(machine.left()) : machine.left();
      const gone = machine.playing ? machine.minutes - left : 0;
      supply.target = radiusOf(machine.playing ? left : machine.minutes);
      takeUp.target = radiusOf(gone);
      const now = TAPES[machine.sound];
      linear(now.stock).forEach((channel, i) => {
        stock[i].target = channel;
      });
      linear(now.lead).forEach((channel, i) => {
        lead[i].target = channel;
      });
      gloss.target = now.gloss;
      SOUNDS.forEach((sound, i) => {
        chosen[i].target = sound === machine.sound ? 1 : 0;
      });
      key.target = machine.pressed ? 1.15 : machine.playing ? 0.8 : 0;

      let path = pathFor(supply.x, takeUp.x, arm.x, nudge.x);
      let busy = Boolean(hand);
      // The tape has to be back on its reel before it can be unthreaded.
      const rewinding = !machine.playing && takeUp.x > HUB + 0.12;
      if (still) {
        moved = machine.playing ? path.heard + 6 : 0;
        speed = 0;
      } else {
        const forward = moved < path.threaded - 0.3;
        let wish = 0;
        if (machine.playing)
          wish = forward ? Math.min(34, 9 + 2.6 * (path.threaded - moved)) : SPEED * 1.35;
        if (machine.playing && moved >= path.heard) wish = SPEED;
        if (!machine.playing && !rewinding && moved > 0) {
          moved = Math.min(moved, path.heard + 12);
          wish = -Math.min(92, 16 + 5 * moved);
        }
        speed = mix(speed, wish, 1 - Math.exp(-(moved < path.threaded ? 6 : 4) * seconds));
        const before = moved;
        moved = Math.max(0, moved + speed * seconds);
        if (moved === 0 && wish <= 0) speed = 0;
        if (before < path.threaded && moved >= path.threaded) arm.v += 3.2;
        if (moved > 10_000) moved = path.heard + 60;
        if (before !== moved && moved < path.heard + 60) busy = true;
      }
      const threaded = moved >= path.threaded - 0.01;
      pinch.target = machine.playing && threaded ? 1 : 0;
      lit.target = machine.playing && moved >= path.heard ? 1 : 0;

      // Fast winding shows in both reels; plain playing only creeps.
      const winding = clamp((supply.target - supply.x) * 14, -16, 16);
      if (!hand && !still) {
        const steady = threaded ? speed / supply.x - winding : speed / supply.x;
        spinning = steady + (spinning - steady) * Math.exp(-3 * seconds);
        if (Math.abs(spinning - steady) > 0.01) busy = true;
        turnA += spinning * seconds;
        run += speed * seconds - winding * seconds * supply.x;
        if (path.rest + moved > path.toHub)
          turnB += (spinning * seconds * supply.x) / Math.max(HUB, takeUp.x);
      }
      if (advanceSprings(springs, seconds, still)) busy = true;
      path = pathFor(supply.x, takeUp.x, arm.x, nudge.x);
      const tapeNow = reach(path, moved, speed, arm.x);

      const scale = view.scale;
      const area = stage.getBoundingClientRect();
      const wide = area.width > 900;
      const unit = wide
        ? Math.min(area.width / 50, area.height / 27.5)
        : Math.min(area.width / 42, area.height / 29);
      focus = unit * DISTANCE;
      origin = [
        area.left - box.left + area.width * (wide ? 0.64 : 0.505),
        area.top - box.top + area.height * (wide ? 0.5 : 0.52),
      ];
      const screen = (x: number, y: number, z: number) => {
        const dx = x - LOOK_AT[0];
        const dy = y - LOOK_AT[1];
        const far = DISTANCE + dy * COS - z * SIN;
        return [origin[0] + (dx / far) * focus, origin[1] - ((dy * SIN + z * COS) / far) * focus];
      };
      // The invisible handle follows the reel it covers.
      const [x0] = screen(SUPPLY[0] - supply.x, SUPPLY[1], 1.4);
      const [x1] = screen(SUPPLY[0] + supply.x, SUPPLY[1], 1.4);
      const [, y0] = screen(SUPPLY[0], SUPPLY[1] + supply.x, 1.4);
      const [, y1] = screen(SUPPLY[0], SUPPLY[1] - supply.x, 1.4);
      const home = room.getBoundingClientRect();
      const [offX, offY] = [box.left - home.left, box.top - home.top];
      reel.style.translate = `${x0 + offX}px ${y0 + offY}px`;
      reel.style.width = `${x1 - x0}px`;
      reel.style.height = `${y1 - y0}px`;

      const at = (element: Element | null) => {
        if (!element) return [-999, -999, 1, 1];
        const place = element.getBoundingClientRect();
        return [
          (place.left + place.width / 2 - box.left) * scale,
          (box.bottom - place.top - place.height / 2) * scale,
          (place.width / 2) * scale,
          (place.height / 2) * scale,
        ];
      };
      const fold = box.bottom - strip.getBoundingClientRect().top;
      const playing = threaded && machine.playing && !still;
      const slips = [1, 2].flatMap((quarter) => {
        const minutes = quarter * 30;
        return minutes < left - 2 ? [radiusOf(minutes), turnA + quarter * 2.4 - 1, 1] : [0, 0, 0];
      });
      view.blend = playing && !busy ? 0.08 : 0.14;
      view.draw(
        busy,
        seconds,
        {
          uV: [0, 0, unit * scale],
          uO: [origin[0] * scale, (box.height - origin[1]) * scale],
          uCam: [COS, SIN, DISTANCE, focus * scale],
          uTg: LOOK_AT,
          uWg: [0, fold * scale, 0, scale],
          uBx: boxes.flatMap(at),
          uRk: at(rack),
          uTp: at(ruler),
          uSw: [-9999, -9999, 1, 1],
          uBt: at(button),
          uPk: supply.x,
          uTk: Math.max(HUB, takeUp.x),
          uRo: turnA % TURN,
          uRh: turnB % TURN,
          uTip: tapeNow.tip,
          uBd: threaded ? path.rest + moved - (path.end - path.toRoller) : -99,
          uLift: 0,
          uEx: 0,
          uDn: path.lead,
          uRed: clamp(lit.x),
          uLit: clamp(lit.x),
          uPin: clamp(pinch.x, -0.1, 1.1),
          uGls: gloss.x,
          uRun: run % 1000,
          uSpl: 0,
          uSplice: 0,
          uKey: key.x,
          uFl: busy || playing ? 1 : 0,
          uS: tapeNow.packed,
          uNs: tapeNow.count,
          uGl: path.roller,
          uSt: stock.map((channel) => channel.x),
          uLd: lead.map((channel) => channel.x),
          uBn: Array<number>(BANDS).fill(0),
          uFg: [...slips, 0, 0, 0],
          uSel: chosen.map((pulled) => pulled.x),
          uMv: busy ? 1 : 0,
          uMo: [
            tapeNow.end[0],
            tapeNow.end[1],
            tapeNow.free ? 1 : 0,
            Math.abs(threaded ? spinning * supply.x : speed) / 60,
          ],
        },
        playing ? [[0, fold, box.width, box.height - fold]] : undefined,
      );
    },
  };
}
