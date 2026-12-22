import { Button, CopyableText, Input, NumberField, RadioGroup, Switch } from "@kb.ui/react";
import { advanceSprings, createSpring, rubberBand } from "@kb.ui/react/motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { createField } from "../kit/gl";
import { type Linked, rangeOf, relate } from "../kit/linked";
import { clamp, linear } from "../kit/math";
import { createProgressive } from "../kit/progressive";
import { Ruler } from "../kit/Ruler";
import { Scene, type SceneView } from "../kit/Scene";
import { useProposal } from "../kit/useProposal";
import { createCamera, layOn } from "./camera";
import { GRID, scatter } from "./cloud";
import { uploadDigits } from "./glyphs";
import { UMBRA } from "./shader";
import "./umbra.css";

const LAMPS = ["#ffbe0b", "#ff4d7d"].map(linear);
type Term = "hours" | "rate" | "price";
// Two digits is all a wall can carry, so hours and rate stop at 99.
const JOB: Linked<Term> = {
  factors: ["hours", "rate"],
  product: "price",
  limits: { hours: [10, 99], rate: [10, 99], price: [100, 9800] },
  gives: { hours: "price", rate: "price", price: "rate" },
};
const KEEP: Record<Term, string> = {
  price: "The price",
  hours: "The hours",
  rate: "The rate",
};
/** Where the block hangs until both people agree, in radians. */
const ASKEW = -0.62;
const SNAP = 0.07;

const spring = (value: number, omega: number, zeta: number) =>
  createSpring(value, [omega * omega, 2 * zeta * omega]);
const digits = (value: number): [number, number] => [Math.floor(value / 10), value % 10];
const euro = (value: number) => `€${Math.round(value).toLocaleString("en-GB")}`;
/** Whole numbers as they are; the rest rounded and marked, so a quote never looks wrong. */
const about = (value: number, sign = "") =>
  Math.abs(value - Math.round(value)) < 0.005
    ? `${sign}${Math.round(value)}`
    : `about ${sign}${sign ? value.toFixed(2) : Math.round(value)}`;

interface Stagehand {
  hours: number;
  rate: number;
  hidden: boolean;
  committed: boolean;
  /** Angle under the finger, or null when the cord is free. */
  held: number | null;
}

function createUmbra(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  stage: Stagehand,
): SceneView {
  const view = createProgressive(canvas, gl, UMBRA, {
    maxScale: 1.6,
    grain: 0.008,
    hold: 48,
    blend: 0.4,
    tone: false,
  });
  const field = createField(gl);
  let cut: ReturnType<typeof uploadDigits> | null = null;
  let disposed = false;
  document.fonts.load('900 300px "Unbounded"', "0123456789").finally(() => {
    if (disposed) return;
    cut = uploadDigits(field, '900 300px "Unbounded", sans-serif', 1.92);
    rebuild();
    view.wake();
  });
  view.textures.uG = field.texture;

  // The cord is a torsion spring: slow, and it swings past before it stops.
  const turn = spring(stage.committed ? 0 : ASKEW, 4, 0.42);
  const lampB = spring(1, 9, 1);
  const pairs = () => [digits(stage.hours), digits(stage.rate)] as const;
  let from = pairs();
  let to = pairs();
  const morph = spring(1, 7, 1);
  const cloud = gl.createTexture();
  const cells = new Uint8Array(GRID.across * GRID.up * GRID.across * 2);
  let present: Uint8Array = new Uint8Array(cells.length / 2);
  function rebuild() {
    if (!cut) return;
    const next = scatter(
      cut.ink(to[1], false),
      cut.ink(to[0], true),
      to.flat().reduce((sum, digit) => sum * 10 + digit, 0),
    );
    for (let i = 0; i < next.length; i++) {
      cells[i * 2] = present[i];
      cells[i * 2 + 1] = next[i];
    }
    present = next;
    gl.bindTexture(gl.TEXTURE_3D, cloud);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(
      gl.TEXTURE_3D,
      0,
      gl.RG8,
      GRID.across,
      GRID.up,
      GRID.across,
      0,
      gl.RG,
      gl.UNSIGNED_BYTE,
      cells,
    );
    for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_3D, side, gl.NEAREST);
  }
  let size = [1, 1];
  let shown = "";

  return {
    resize(width, height) {
      size = [width, height];
      view.resize();
    },
    frame(seconds, still) {
      if (!cut) return;
      const wanted = pairs();
      if (String(wanted) !== String(to)) {
        from = to;
        to = wanted;
        morph.x = 0;
        morph.v = 0;
        rebuild();
        // Without motion the pose is unchanged, so only this asks for the new picture.
        view.restart();
      }
      lampB.target = stage.hidden ? 0 : 1;
      turn.target = stage.committed ? 0 : ASKEW;
      if (stage.held !== null) {
        turn.v = (stage.held - turn.x) / Math.max(0.008, seconds);
        turn.v = clamp(turn.v, -6, 6);
        turn.x = stage.held;
      }
      const free = [lampB, morph];
      if (stage.held === null) free.push(turn);
      advanceSprings(free, seconds, still);
      // Once nothing shifts by a pixel, start averaging the picture clean.
      const pose = [turn, lampB, morph].map((part) => part.x.toFixed(3)).join();
      if (still && pose !== shown) view.restart();
      shown = pose;
      const moving =
        stage.held !== null ||
        free.some((part) => Math.abs(part.v) > 0.012 || Math.abs(part.x - part.target) > 0.002);
      canvas.dataset.angle = turn.x.toFixed(3);
      const camera = createCamera(size[0], size[1]);
      const scale = view.scale;
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_3D, cloud);
      view.draw(moving, seconds, {
        uCl: 7,
        uE: camera.eye,
        uX: camera.right,
        uU: camera.up,
        uF: camera.forward,
        uC: [camera.focal * scale, camera.centre[0] * scale, (size[1] - camera.centre[1]) * scale],
        uLa: LAMPS[0],
        uLb: LAMPS[1].map((channel) => channel * clamp(lampB.x)),
        uTh: turn.x,
        uHs: cut.half,
        uMa: clamp(morph.x),
        uNa: [...from[0], ...to[0]],
        uNb: [...from[1], ...to[1]],
      });
    },
    dispose() {
      disposed = true;
      gl.deleteTexture(field.texture);
      gl.deleteTexture(cloud);
    },
  };
}

/** Words painted on a wall, in the room's own perspective. */
function WallWords({
  side,
  size,
  children,
}: {
  side: "left" | "right";
  size: readonly [number, number];
  children: string;
}) {
  const transform = useMemo(() => {
    if (!size[0]) return "none";
    const { project } = createCamera(size[0], size[1]);
    const [near, far, top, bottom] = [5.5, 2.8, 0.8, 0.407];
    const at = (along: number, y: number) =>
      project(side === "left" ? [0, y, along] : [along, y, 0]);
    const [start, end] = side === "left" ? [near, far] : [far, near];
    return layOn(440, 64, [at(start, top), at(end, top), at(end, bottom), at(start, bottom)]);
  }, [side, size]);
  return (
    <span className="umbra-wall" data-side={side} style={{ transform }} aria-hidden="true">
      {children}
    </span>
  );
}

function FlatUmbra({
  hours,
  rate,
  hidden,
  committed,
}: {
  hours: number;
  rate: number;
  hidden: boolean;
  committed: boolean;
}) {
  return (
    <svg viewBox="0 0 1000 440" preserveAspectRatio="xMidYMid slice">
      <title>Two walls, each carrying one number</title>
      <rect className="umbra-flat-a" width="500" height="440" />
      <rect className="umbra-flat-b" x="500" width="500" height="440" />
      <path className="umbra-flat-floor" d="M0 440 L500 330 L1000 440Z" />
      <g className="umbra-flat-number" textAnchor="middle">
        <text
          x="230"
          y="270"
          transform={committed ? undefined : "translate(60 0) skewX(-14) scale(.8 1)"}
        >
          {hours}
        </text>
        <text
          x="770"
          y="270"
          transform={committed ? undefined : "translate(94 0) skewX(14) scale(.8 1)"}
        >
          {hidden ? "" : rate}
        </text>
      </g>
    </svg>
  );
}

/** One wall's number: type it, or drag the ruler under it. */
function Figure({
  term,
  label,
  unit,
  value,
  range,
  onChange,
}: {
  term: "hours" | "rate";
  label: string;
  unit: string;
  value: number;
  range: readonly [number, number];
  onChange: (value: number) => void;
}) {
  // The exact limits can fall between whole numbers; the ruler only stops on whole ones.
  const [min, max] = [Math.ceil(range[0] - 1e-6), Math.floor(range[1] + 1e-6)];
  return (
    <div className="umbra-term" data-term={term}>
      <div className="umbra-figure">
        {term === "rate" && <b aria-hidden="true">€</b>}
        <NumberField
          label={label}
          visuallyHidden
          value={Math.round(value)}
          onValueChange={(next) => next !== null && next >= min && next <= max && onChange(next)}
          min={min}
          max={max}
          className="x-bare"
        />
        <span aria-hidden="true">{unit}</span>
      </div>
      <Ruler
        label={`${label}, ruler`}
        value={value}
        valueText={term === "rate" ? `${euro(value)} an hour` : `${Math.round(value)} hours`}
        onValueChange={onChange}
        min={min}
        max={max}
        pixelsPerStep={14}
      />
    </div>
  );
}

export function Umbra() {
  const [quote, change] = useProposal({
    name: "Poster design",
    keep: "price" as Term,
    hours: 40,
    rate: 30,
    price: 1200,
    fixed: false,
  });
  const { name, keep, hours, rate, price, fixed, committed } = quote;
  const set = (term: Term) => (value: number) => change(relate(JOB, quote, keep, term, value));
  const range = (term: Term) => rangeOf(JOB, quote, keep, term);
  const look = { hours: Math.round(hours), rate: Math.round(rate), hidden: fixed, committed };
  const stage = useRef<Stagehand>({ ...look, held: null });
  Object.assign(stage.current, look);

  const room = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<readonly [number, number]>([0, 0]);
  useEffect(() => {
    const element = room.current;
    if (!element) return;
    const watch = new ResizeObserver(() => setSize([element.clientWidth, element.clientHeight]));
    watch.observe(element);
    return () => watch.disconnect();
  }, []);

  const grip = useRef<{ x: number; angle: number } | null>(null);
  const angle = () => Number(room.current?.querySelector("canvas")?.dataset.angle ?? ASKEW);
  const letGo = () => {
    if (!grip.current) return;
    grip.current = null;
    const reached = stage.current.held;
    stage.current.held = null;
    // Turning it until both numbers read is the same act as pressing the button.
    if (reached !== null && Math.abs(reached) < SNAP) change("commit");
  };

  const job = name.trim() || "This job";
  const text = fixed
    ? `${job}: ${euro(price)}, fixed price.`
    : `${job}: ${about(hours)} hours at ${about(rate, "€")} an hour, ${euro(price)} in total.`;
  return (
    <section
      className="world umbra"
      id="umbra"
      aria-labelledby="umbra-name"
      data-state={committed ? "committed" : "proposed"}
      data-hidden={fixed ? "" : undefined}
      data-kb-depth="off"
    >
      <div className="umbra-room" ref={room}>
        <Scene
          className="umbra-scene"
          setup={(canvas, gl) => createUmbra(canvas, gl, stage.current)}
          flat={
            <FlatUmbra hours={look.hours} rate={look.rate} hidden={fixed} committed={committed} />
          }
        />
        <WallWords side="left" size={size}>
          hours of work
        </WallWords>
        <WallWords side="right" size={size}>
          {fixed ? "" : "euros an hour"}
        </WallWords>
        <div
          className="umbra-turn"
          data-grab
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            grip.current = { x: event.clientX, angle: angle() };
            stage.current.held = grip.current.angle;
          }}
          onPointerMove={(event) => {
            if (!grip.current) return;
            const wanted = grip.current.angle + (event.clientX - grip.current.x) * 0.0062;
            const limit = 1.05;
            const over = Math.abs(wanted) - limit;
            const free = over > 0 ? Math.sign(wanted) * (limit + rubberBand(over, 0.4)) : wanted;
            stage.current.held = Math.abs(free) < SNAP ? free * 0.25 : free;
          }}
          onPointerUp={letGo}
          onPointerCancel={letGo}
        />
      </div>

      <Figure
        term="hours"
        label="Hours of work"
        unit="hours"
        value={hours}
        range={range("hours")}
        onChange={set("hours")}
      />
      <div className="umbra-price">
        <div className="umbra-figure">
          <b aria-hidden="true">€</b>
          <NumberField
            label="Price"
            visuallyHidden
            value={Math.round(price)}
            onValueChange={(value) => {
              const [low, high] = range("price");
              if (value !== null && value >= low - 1 && value <= high + 1) set("price")(value);
            }}
            min={Math.ceil(range("price")[0])}
            max={Math.floor(range("price")[1])}
            step={50}
            className="x-bare"
          />
        </div>
        <RadioGroup
          label="Keep the same"
          value={keep}
          onValueChange={(next) => change({ keep: next as Term })}
          className="umbra-keep"
        >
          {Object.entries(KEEP).map(([term, words]) => (
            <RadioGroup.Item key={term} value={term}>
              {words}
            </RadioGroup.Item>
          ))}
        </RadioGroup>
      </div>
      <Figure
        term="rate"
        label="Hourly rate"
        unit="an hour"
        value={rate}
        range={range("rate")}
        onChange={set("rate")}
      />

      <div className="umbra-side umbra-yours">
        <div className="umbra-intro">
          <h2 id="umbra-name">Price a job</h2>
          <p>Hours times rate is the price. Change one and see what it does to the others.</p>
        </div>
        <Input
          label="What is the job?"
          value={name}
          onChange={(event) => change({ name: event.currentTarget.value })}
          maxLength={40}
          className="umbra-name"
        />
      </div>
      <div className="umbra-side umbra-theirs">
        <Switch
          label="Show the client one fixed price"
          checked={fixed}
          onCheckedChange={(next) => change({ fixed: next })}
          size="lg"
        />
        <div className="umbra-seal">
          <Button size="lg" onClick={() => change("commit")}>
            Write the quote
          </Button>
          <p aria-live="polite">{committed ? "Ready to send." : text}</p>
          {committed && (
            <CopyableText value={text} mono={false} format="text" copyLabel="Copy quote" />
          )}
        </div>
      </div>
    </section>
  );
}
