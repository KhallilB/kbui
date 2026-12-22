import { Button, NumberField, RadioGroup, Switch } from "@kb.ui/react";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { Into } from "../kit/Into";
import { clamp } from "../kit/math";
import { Point } from "../kit/Point";
import { Ruler } from "../kit/Ruler";
import { Scene } from "../kit/Scene";
import { useProposal } from "../kit/useProposal";
import {
  betterSpot,
  CLEAR,
  curveAt,
  edgeOf,
  fieldOf,
  HEARD,
  metresBetween,
  planOf,
  type Room,
  type Spot,
  sample,
  spreadOf,
} from "./room";
import { type Bench, createNodal } from "./scene";
import { createVoice, noteOf } from "./voice";
import "./nodal.css";

const ROOMS = {
  Bedroom: { room: { width: 3.2, depth: 4 }, speaker: [0.5, 0.1], chair: [0.5, 0.6] },
  "Living room": { room: { width: 4.6, depth: 6.2 }, speaker: [0.2, 0.08], chair: [0.5, 0.62] },
  Studio: { room: { width: 7, depth: 5 }, speaker: [0.3, 0.1], chair: [0.62, 0.55] },
} as const satisfies Record<string, { room: Room; speaker: Spot; chair: Spot }>;
type Name = keyof typeof ROOMS;
const SIDE = { min: 2.2, max: 9 };

/** How a listener would put it. */
function heardAs(level: number) {
  if (level > 5) return "it booms";
  if (level > -5) return "it sounds right";
  return level > -12 ? "it sounds weak" : "it is almost gone";
}

const metres = (value: number) => value.toFixed(1);
const placeOf = (room: Room, [x, y]: Spot) =>
  `${metres(x * room.width)} m from the left wall, ${metres(y * room.depth)} m from the front`;

/** Keeps a thing off the walls and out of the other thing's way. */
function settleSpot(room: Room, wanted: Spot, other: Spot, now: Spot): Spot {
  const inside = ([x, y]: Spot): Spot => [
    clamp(x, CLEAR.wall / room.width, 1 - CLEAR.wall / room.width),
    clamp(y, CLEAR.wall / room.depth, 1 - CLEAR.wall / room.depth),
  ];
  const spot = inside(wanted);
  const gap = metresBetween(room, spot, other);
  if (gap >= CLEAR.chair) return spot;
  const push = CLEAR.chair / Math.max(gap, 0.01) + 1e-3;
  const pushed = inside([
    other[0] + (spot[0] - other[0]) * push,
    other[1] + (spot[1] - other[1]) * push,
  ]);
  return metresBetween(room, pushed, other) >= CLEAR.chair - 1e-3 ? pushed : now;
}

/** The figure drawn directly from the maths: the quiet places, inked. */
function FlatNodal({ drive }: { drive: Bench }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { room, hertz, speaker, committed } = drive;
  useEffect(() => {
    const pen = canvas.current?.getContext("2d");
    if (!pen) return;
    const size = 720;
    const field = fieldOf(room, speaker, hertz);
    const edge = edgeOf(room, size);
    const image = pen.createImageData(size, size);
    const width = committed ? 0.2 : 0.4;
    for (let i = 0; i < size * size; i++) {
      const moved = sample(field, ((i % size) + 0.5) / size, (Math.floor(i / size) + 0.5) / size);
      const salted = moved < width && (committed || (i + Math.floor(i / size)) % 2 === 0);
      const shade = salted ? 255 : 16;
      image.data.set([shade, shade, shade, edge[i] < 0 ? 255 : 0], i * 4);
    }
    pen.putImageData(image, 0, 0);
  }, [room, hertz, speaker, committed]);
  return <canvas ref={canvas} width={720} height={720} className="nodal-flat" />;
}

export function Nodal() {
  const [plan, change] = useProposal({
    name: "Living room" as Name | "",
    ...(ROOMS["Living room"] as { room: Room; speaker: Spot; chair: Spot }),
    hertz: 56,
    aloud: false,
  });
  const { name, room, speaker, chair, hertz, aloud, committed } = plan;
  const [pulse, setPulse] = useState(0);
  const [advice, setAdvice] = useState("");
  const holder = useRef<HTMLDivElement>(null);
  const voice = useMemo(createVoice, []);
  useEffect(() => () => voice.hush(), [voice]);

  const drive: Bench = { room, hertz, speaker, chair, committed, still: false, pulse };
  const bench = useRef(drive);
  Object.assign(bench.current, drive);

  const curve = useMemo(() => curveAt(room, speaker, chair), [room, speaker, chair]);
  const level = curve[hertz - HEARD.min];
  const weakest = HEARD.min + curve.indexOf(Math.min(...curve));
  const spread = Math.round(spreadOf(curve));

  // Only a change made by the person makes a sound.
  const sounds = useRef(false);
  useEffect(() => {
    if (sounds.current && aloud) voice.touch(hertz, level);
    sounds.current = false;
  }, [voice, aloud, hertz, level]);
  function set(next: Parameters<typeof change>[0]) {
    sounds.current = true;
    setAdvice("");
    change(next);
  }
  const resize = (next: Room) =>
    set({
      name: "",
      room: next,
      speaker: settleSpot(next, speaker, [9, 9], speaker),
      chair: settleSpot(next, chair, speaker, chair),
    });

  const sheet = planOf(room);
  const facing =
    (Math.atan2((speaker[0] - chair[0]) * room.width, (chair[1] - speaker[1]) * room.depth) * 180) /
    Math.PI;
  const reading = `${Math.abs(Math.round(level))} dB ${level < 0 ? "below" : "above"} average`;
  return (
    <section
      className="world nodal"
      id="nodal"
      aria-labelledby="nodal-name"
      data-state={committed ? "committed" : "proposed"}
      data-kb-depth="off"
    >
      <Scene
        className="nodal-scene"
        setup={(canvas, gl) =>
          createNodal(canvas, gl, bench.current, () => holder.current?.getBoundingClientRect())
        }
        flat={
          <Into holder={holder}>
            <FlatNodal drive={drive} />
          </Into>
        }
      />
      <div className="nodal-grid">
        <header className="nodal-intro">
          <h2 id="nodal-name">Place your speaker</h2>
          <p>
            Bass is louder in some spots than others. Salt collects where a note goes quiet, so keep
            your chair off it.
          </p>
        </header>

        <div
          className="nodal-plate"
          ref={holder}
          style={
            {
              "--x0": sheet.x,
              "--y0": sheet.y,
              "--w": sheet.width,
              "--h": sheet.height,
            } as CSSProperties
          }
        >
          <div className="nodal-side" data-side="width">
            <NumberField
              label="Room width in metres"
              visuallyHidden
              value={room.width}
              onValueChange={(width) =>
                width !== null &&
                width >= SIDE.min &&
                width <= SIDE.max &&
                resize({ ...room, width })
              }
              {...SIDE}
              step={0.1}
              className="x-bare"
            />
            <span aria-hidden="true">m wide</span>
          </div>
          <div className="nodal-side" data-side="depth">
            <NumberField
              label="Room depth in metres"
              visuallyHidden
              value={room.depth}
              onValueChange={(depth) =>
                depth !== null &&
                depth >= SIDE.min &&
                depth <= SIDE.max &&
                resize({ ...room, depth })
              }
              {...SIDE}
              step={0.1}
              className="x-bare"
            />
            <span aria-hidden="true">m deep</span>
          </div>
          <div className="nodal-room" data-guided={advice ? "" : undefined}>
            <Point
              label="Speaker"
              x={speaker[0]}
              y={speaker[1]}
              constrain={(x, y) => settleSpot(room, [x, y], chair, speaker)}
              onMove={(x, y) => set({ speaker: [x, y] })}
              valueText={placeOf(room, speaker)}
              className="nodal-speaker"
            >
              <span style={{ rotate: `${facing}deg` }} />
            </Point>
            <Point
              label="Chair"
              x={chair[0]}
              y={chair[1]}
              constrain={(x, y) => settleSpot(room, [x, y], speaker, chair)}
              onMove={(x, y) => set({ chair: [x, y] })}
              valueText={`${placeOf(room, chair)}. ${reading} at ${hertz} hertz`}
              className="nodal-chair"
            >
              <span />
            </Point>
          </div>
        </div>

        <RadioGroup
          label="Start from"
          visuallyHidden
          value={name}
          onValueChange={(next) => set({ name: next as Name, ...ROOMS[next as Name] })}
          className="nodal-plates"
        >
          {Object.entries(ROOMS).map(([each, { room: size }]) => (
            <RadioGroup.Item key={each} value={each}>
              <svg viewBox="0 0 9 7" aria-hidden="true">
                <rect
                  x={(9 - size.width) / 2}
                  y={7 - size.depth}
                  width={size.width}
                  height={size.depth}
                />
              </svg>
              <span>{each}</span>
            </RadioGroup.Item>
          ))}
        </RadioGroup>

        <div className="nodal-act">
          <Button
            size="lg"
            onClick={() => {
              change("commit");
              setPulse((count) => count + 1);
              if (aloud) voice.sweep(curve);
            }}
          >
            Keep this spot
          </Button>
          <Button
            size="lg"
            variant="secondary"
            onClick={() => {
              const spot = betterSpot(room, speaker, chair);
              set(spot ? { speaker: spot } : "touch");
              setAdvice(
                spot
                  ? `Moved the speaker to the most even spot for your chair.`
                  : "There is no better place in front of that chair.",
              );
            }}
          >
            Find a better one
          </Button>
          <Switch
            label="Let me hear it, on headphones"
            checked={aloud}
            onCheckedChange={(next) => {
              if (!next) voice.hush();
              set({ aloud: next });
            }}
            size="lg"
          />
          <p aria-live="polite">
            {committed
              ? `Speaker: ${placeOf(room, speaker)}. Chair: ${placeOf(room, chair)}. The bass is uneven by about ${spread} dB, weakest at ${weakest} hertz.`
              : advice || `From here the bass is uneven by about ${spread} dB. Lower is better.`}
          </p>
        </div>
      </div>
      <div className="nodal-bar">
        <div className="nodal-pitch">
          <NumberField
            label="Note in hertz"
            visuallyHidden
            value={hertz}
            onValueChange={(value) =>
              value !== null &&
              value >= HEARD.min &&
              value <= HEARD.max &&
              set({ hertz: Math.round(value) })
            }
            min={HEARD.min}
            max={HEARD.max}
            className="x-bare nodal-number"
          />
          <p className="nodal-unit">hertz, {noteOf(hertz)}</p>
          <p className="nodal-heard">
            In your chair {heardAs(level)}: {reading}.
          </p>
        </div>
        <Ruler
          className="nodal-ruler"
          label="Note, ruler"
          value={hertz}
          valueText={`${hertz} hertz, ${reading}`}
          onValueChange={(value) => set({ hertz: value })}
          min={HEARD.min}
          max={HEARD.max}
          major={10}
          pixelsPerStep={9}
          trace={(value) => (curve[value - HEARD.min] + 26) / 40}
        />
      </div>
    </section>
  );
}
