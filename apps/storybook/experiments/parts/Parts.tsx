import { NumberField, RadioGroup, ToggleButton, ToggleGroup } from "@kb.ui/react";
import { type CSSProperties, type ReactNode, useState } from "react";
import { Allotment, type AllotmentPart } from "../kit/Allotment";
import { type Linked, rangeOf, relate } from "../kit/linked";
import { clamp } from "../kit/math";
import { Point } from "../kit/Point";
import { Ruler } from "../kit/Ruler";
import "./parts.css";

function Example({
  title,
  result,
  children,
}: {
  title: string;
  result: string;
  children: ReactNode;
}) {
  return (
    <div className="part-example">
      <h4>{title}</h4>
      <div className="part-stage">{children}</div>
      <p>{result}</p>
    </div>
  );
}

function Part({
  name,
  use,
  keys,
  children,
}: {
  name: string;
  use: string;
  keys: string;
  children: ReactNode;
}) {
  return (
    <section className="part" aria-labelledby={`part-${name.replaceAll(" ", "-")}`}>
      <div className="part-about">
        <h3 id={`part-${name.replaceAll(" ", "-")}`}>{name}</h3>
        <p>{use}</p>
        <p>
          <b>Keyboard</b> {keys}
        </p>
      </div>
      <div className="part-examples">{children}</div>
    </section>
  );
}

const euro = (value: number) => `€${Math.round(value).toLocaleString("en-GB")}`;
const clock = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
/** Example data: homes for rent around each price, most near €1,300. */
const homesAt = (rent: number) => 34 * Math.exp(-(((Math.log(rent) - Math.log(1300)) / 0.3) ** 2));
const homesUpTo = (rent: number) => {
  let homes = 0;
  for (let price = 600; price <= rent; price += 50) homes += homesAt(price);
  return Math.round(homes);
};
const BUSY = [
  [540, 600],
  [690, 780],
  [900, 945],
  [1005, 1080],
];
const isFree = (minutes: number) => BUSY.every(([from, to]) => minutes < from || minutes >= to);

function Rulers() {
  const [rent, setRent] = useState(1150);
  const [time, setTime] = useState(645);
  const [light, setLight] = useState(0.5);
  return (
    <Part
      name="Ruler"
      use="Pick a number by dragging or flicking the scale. The bars show what is there before you stop."
      keys="arrows step, Page Up and Down jump to the next label, Home and End go to the ends."
    >
      <Example title="Highest rent" result={`${homesUpTo(rent)} homes up to ${euro(rent)}`}>
        <Ruler
          label="Highest rent"
          value={rent}
          valueText={`${euro(rent)}, ${homesUpTo(rent)} homes`}
          onValueChange={setRent}
          min={600}
          max={2400}
          step={50}
          major={4}
          format={euro}
          trace={(price) => homesAt(price) / 34}
        />
      </Example>
      <Example
        title="Meeting time"
        result={`${clock(time)} is ${isFree(time) ? "free for everyone" : "taken"}`}
      >
        <Ruler
          label="Meeting time"
          value={time}
          valueText={`${clock(time)}, ${isFree(time) ? "free" : "taken"}`}
          onValueChange={setTime}
          min={480}
          max={1080}
          step={15}
          major={4}
          format={clock}
          trace={(minutes) => (isFree(minutes) ? 1 : 0.12)}
        />
      </Example>
      <Example title="Photo brightness" result={`${light > 0 ? "+" : ""}${light.toFixed(1)} stops`}>
        <div
          className="part-photo"
          style={{ filter: `brightness(${2 ** (light / 1.6)})` }}
          aria-hidden="true"
        >
          <Coast />
        </div>
        <Ruler
          label="Photo brightness"
          value={light}
          valueText={`${light.toFixed(1)} stops`}
          onValueChange={setLight}
          min={-3}
          max={3}
          step={0.1}
          major={10}
          pixelsPerStep={8}
          format={(stops) => `${stops > 0 ? "+" : ""}${Math.round(stops)}`}
        />
      </Example>
    </Part>
  );
}

/** A small picture with one clear subject, cropped by its view box. */
function Coast({ crop = "0 0 160 100" }: { crop?: string }) {
  return (
    <svg viewBox={crop} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="160" height="100" fill="#f6b98a" />
      <circle cx="38" cy="46" r="13" fill="#fff1cf" />
      <path d="M0 56h160v44H0z" fill="#27647b" />
      <path d="M0 66h160v34H0z" fill="#1c4d63" />
      <path d="M84 74c12-16 30-20 44-18 14 1 24 6 32 12v32H76z" fill="#26352c" />
      <path d="M112 58l2.4-34h9.2l2.4 34z" fill="#f7f3ea" />
      <path d="M113.6 36h10.8l.6 8h-12z" fill="#c8351f" />
      <path d="M113 24h12v-7l-6-5-6 5z" fill="#c8351f" />
      <path d="M116.5 17.500h5v5h-5z" fill="#ffe9a0" />
    </svg>
  );
}
const cropAt = (x: number, y: number, width: number, height: number) =>
  `${clamp(x * 160 - width / 2, 0, 160 - width)} ${clamp(y * 100 - height / 2, 0, 100 - height)} ${width} ${height}`;

function quadrant(value: number, effort: number) {
  if (value >= 0.5) return effort < 0.5 ? "Do it now" : "Plan it properly";
  return effort < 0.5 ? "Fill a quiet hour" : "Leave it";
}

function Points() {
  const [focus, setFocus] = useState([0.74, 0.34]);
  const [task, setTask] = useState([0.3, 0.26]);
  const [lamp, setLamp] = useState([0.24, 0.3]);
  const kelvin = Math.round((2200 + lamp[0] * 4300) / 100) * 100;
  const bright = Math.round((1 - lamp[1]) * 100);
  const glow = `color-mix(in oklab, #ff9d3c, #cfe2ff ${Math.round(lamp[0] * 100)}%)`;
  return (
    <Part
      name="Point"
      use="Set two things at once by putting a mark in the right place. It speaks a place, not two decimals."
      keys="arrows move it, Shift moves it four times as far."
    >
      <Example title="What must stay in the photo" result="Both crops keep the marked spot in view">
        <div className="part-focus">
          <div className="part-pad">
            <Coast />
            <Point
              label="Focus of the photo"
              x={focus[0]}
              y={focus[1]}
              onMove={(x, y) => setFocus([x, y])}
              valueText={`${Math.round(focus[0] * 100)} percent across, ${Math.round(focus[1] * 100)} percent down`}
              className="part-ring"
            />
          </div>
          <Coast crop={cropAt(focus[0], focus[1], 44, 44)} />
          <Coast crop={cropAt(focus[0], focus[1], 88, 22)} />
        </div>
      </Example>
      <Example title="Is this task worth doing?" result={quadrant(1 - task[1], task[0])}>
        <div className="part-pad" data-grid>
          <span data-side="top">More useful</span>
          <span data-side="right">More work</span>
          <Point
            label="Task"
            x={task[0]}
            y={task[1]}
            onMove={(x, y) => setTask([x, y])}
            valueText={quadrant(1 - task[1], task[0])}
            className="part-dot"
          />
        </div>
      </Example>
      <Example title="Reading lamp" result={`${kelvin} K at ${bright}%`}>
        <div
          className="part-pad"
          data-lamp
          style={
            {
              "--glow": glow,
              "--at-x": `${lamp[0] * 100}%`,
              "--at-y": `${lamp[1] * 100}%`,
              "--power": bright / 100,
            } as CSSProperties
          }
        >
          <Point
            label="Lamp colour and brightness"
            x={lamp[0]}
            y={lamp[1]}
            onMove={(x, y) => setLamp([x, y])}
            valueText={`${kelvin} kelvin, ${bright} percent`}
            className="part-ring"
          />
        </div>
      </Example>
    </Part>
  );
}

const AGENDA = [
  { id: "news", label: "News", min: 5, give: 2 },
  { id: "demo", label: "Demo", min: 5, give: 1 },
  { id: "decide", label: "Decide", min: 10, give: 0.6 },
];
const DISK = [
  { id: "system", label: "System", min: 60, give: 0 },
  { id: "files", label: "Files", min: 100, give: 1 },
  { id: "backup", label: "Backup", min: 100, give: 1.4 },
];
const DAY = [
  { id: "sleep", label: "Sleep", min: 4, give: 0.6 },
  { id: "work", label: "Work", min: 1, give: 0.8 },
  { id: "home", label: "Home", min: 1, give: 1 },
  { id: "free", label: "Free", min: 0.5, give: 2 },
];

function Shares({
  title,
  result,
  label,
  parts,
  rows,
  start,
  step,
  unit,
  fixable = false,
}: {
  title: string;
  result: string;
  label: string;
  parts: readonly AllotmentPart[];
  rows: readonly (readonly string[])[];
  start: Record<string, number>;
  step: number;
  unit: string;
  fixable?: boolean;
}) {
  const [shares, setShares] = useState(start);
  const [fixed, setFixed] = useState<string[]>([]);
  return (
    <Example title={title} result={result}>
      <Allotment
        className="part-shares"
        label={label}
        parts={parts.map((part) => (fixed.includes(part.id) ? { ...part, give: 0 } : part))}
        rows={rows}
        shares={shares}
        onSharesChange={setShares}
        step={step}
        formatShare={(share) => `${share} ${unit}`}
      >
        {({ id, share }) => (
          <span>
            {parts.find((part) => part.id === id)?.label}
            <b>
              {Math.round(share / step) * step} {unit}
            </b>
          </span>
        )}
      </Allotment>
      {fixable && (
        <ToggleGroup aria-label="Parts that stay fixed" value={fixed} onValueChange={setFixed}>
          {parts.map((part) => (
            <ToggleButton key={part.id} value={part.id} size="sm">
              {part.label}
            </ToggleButton>
          ))}
        </ToggleGroup>
      )}
    </Example>
  );
}

function Allotments() {
  return (
    <Part
      name="Allotment"
      use="Share out a fixed total. Growing one part squeezes the others, softest first, so the total is always right."
      keys="Tab to a part, arrows change it one step, Page Up and Down four steps."
    >
      <Shares
        title="One-hour meeting"
        result="Always 60 minutes, so it ends on time"
        label="Meeting, 60 minutes"
        parts={AGENDA}
        rows={[["news"], ["demo"], ["decide"]]}
        start={{ news: 10, demo: 20, decide: 30 }}
        step={5}
        unit="min"
      />
      <Shares
        title="Splitting a disk"
        result="System can’t shrink, so files and backup trade"
        label="Disk, 1,000 GB"
        parts={DISK}
        rows={[["system", "files", "backup"]]}
        start={{ system: 200, files: 500, backup: 300 }}
        step={10}
        unit="GB"
      />
      <Shares
        title="A day"
        result="Press a name to fix it; the rest works round it"
        label="Day, 24 hours"
        parts={DAY}
        rows={[["sleep"], ["work", "home"], ["free"]]}
        start={{ sleep: 8, work: 8, home: 5, free: 3 }}
        step={0.5}
        unit="h"
        fixable
      />
    </Part>
  );
}

const TRIP: Linked<"speed" | "time" | "distance"> = {
  factors: ["speed", "time"],
  product: "distance",
  limits: { speed: [10, 130], time: [0.5, 12], distance: [5, 1500] },
  gives: { speed: "time", time: "distance", distance: "time" },
};
const TEAM: Linked<"seats" | "price" | "bill"> = {
  factors: ["seats", "price"],
  product: "bill",
  limits: { seats: [1, 400], price: [2, 60], bill: [2, 24_000] },
  gives: { seats: "bill", price: "bill", bill: "seats" },
};
const PRINT: Linked<"width" | "dots" | "pixels"> = {
  factors: ["width", "dots"],
  product: "pixels",
  limits: { width: [2, 120], dots: [28, 240], pixels: [400, 12_000] },
  gives: { width: "dots", dots: "width", pixels: "dots" },
};

function LinkedFields<Name extends string>({
  title,
  link,
  start,
  hold,
  labels,
  steps,
  result,
}: {
  title: string;
  link: Linked<Name>;
  start: Record<Name, number>;
  hold: Name;
  labels: Record<Name, string>;
  steps: Record<Name, number>;
  result: (values: Record<Name, number>) => string;
}) {
  const [values, setValues] = useState(start);
  const [held, setHeld] = useState(hold);
  const names = [...link.factors, link.product];
  return (
    <Example title={title} result={result(values)}>
      <div className="part-linked">
        {names.map((name) => {
          const [low, high] = rangeOf(link, values, held, name);
          const step = steps[name];
          return (
            <NumberField
              key={name}
              label={labels[name]}
              value={Math.round(values[name] / step) * step}
              min={Math.ceil(low / step) * step}
              max={Math.floor(high / step) * step}
              step={step}
              onValueChange={(value) =>
                value !== null &&
                value >= low - step &&
                value <= high + step &&
                setValues(relate(link, values, held, name, value))
              }
            />
          );
        })}
      </div>
      <RadioGroup
        label="Keep the same"
        value={held}
        onValueChange={(next) => setHeld(next as Name)}
      >
        {names.map((name) => (
          <RadioGroup.Item key={name} value={name}>
            {labels[name].replace(/,.*/, "")}
          </RadioGroup.Item>
        ))}
      </RadioGroup>
    </Example>
  );
}

function LinkedValues() {
  return (
    <Part
      name="Linked values"
      use="Two numbers that multiply to a third. Say which one stays, change any other, and the last one follows."
      keys="ordinary number fields and choices, so nothing new to learn."
    >
      <LinkedFields
        title="Driving there"
        link={TRIP}
        start={{ speed: 80, time: 3, distance: 240 }}
        hold="distance"
        labels={{ speed: "Speed, km/h", time: "Hours", distance: "Distance, km" }}
        steps={{ speed: 5, time: 0.25, distance: 10 }}
        result={({ time }) => `About ${clock(Math.round(time * 60))} hours on the road`}
      />
      <LinkedFields
        title="Buying software"
        link={TEAM}
        start={{ seats: 25, price: 12, bill: 300 }}
        hold="price"
        labels={{ seats: "Seats", price: "Price each, €", bill: "Monthly bill, €" }}
        steps={{ seats: 1, price: 1, bill: 10 }}
        result={({ bill }) => `${euro(bill * 12)} a year`}
      />
      <LinkedFields
        title="Printing a photo"
        link={PRINT}
        start={{ width: 30, dots: 120, pixels: 3600 }}
        hold="pixels"
        labels={{ width: "Width, cm", dots: "Dots per cm", pixels: "Photo width, px" }}
        steps={{ width: 1, dots: 1, pixels: 100 }}
        result={({ dots }) =>
          dots >= 100 ? "Sharp in the hand" : dots >= 60 ? "Fine on a wall" : "Will look soft"
        }
      />
    </Part>
  );
}

/** Every new part, away from its showpiece: plain kbui style, unrelated everyday jobs. */
export function Parts() {
  return (
    <section className="parts" id="parts" aria-labelledby="parts-name">
      <header>
        <h2 id="parts-name">The parts on their own</h2>
        <p>
          The four tools share these parts. Here they are in kbui’s own style, doing other jobs.
        </p>
      </header>
      <Rulers />
      <Points />
      <Allotments />
      <LinkedValues />
    </section>
  );
}
