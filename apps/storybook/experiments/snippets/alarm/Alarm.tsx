import { Button, NumberField, RadioGroup, Switch } from "@kb.ui/react";
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Into } from "../../kit/Into";
import { clamp, snap } from "../../kit/math";
import { Scene } from "../../kit/Scene";
import { arcOf, drawDial, drawPaper, UNIT } from "./dial";
import { type Board, createPlate, createSky, DETENT } from "./scene";
import { clockOf, rings, SENSORS, type Sensor, type SensorName, yesterday } from "./sensors";
import { beep } from "./voice";
import "./alarm.css";

const NAMES = Object.keys(SENSORS) as SensorName[];
const NOW = 1439;
const MAX_WAIT = 60;
const say = (value: number) => String(Math.round(value)).replace("-", "−");
const minutes = (count: number) => (count === 1 ? "1 minute" : `${count} minutes`);
const listed = (times: number[]) => {
  const all = times.map(clockOf);
  return all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`;
};
const times = (count: number) => (count === 1 ? "once" : count === 2 ? "twice" : `${count} times`);

/** Angle of the pointer from straight up, in degrees. */
function turnOf(event: PointerEvent, element: Element) {
  const box = element.getBoundingClientRect();
  return (
    (Math.atan2(
      event.clientX - box.left - box.width / 2,
      -(event.clientY - box.top - box.height / 2),
    ) *
      180) /
    Math.PI
  );
}
const shortest = (turn: number) => ((turn + 540) % 360) - 180;

function outcome(rung: number[], crossed: number, sensor: Sensor, on: boolean) {
  const would = on
    ? "Yesterday this would have rung"
    : "Switched off. Yesterday it would have rung";
  if (!crossed) return "Yesterday it never went that high, so this would have stayed quiet.";
  if (!rung.length)
    return `This would have stayed quiet yesterday, even though it went over ${times(crossed)}.`;
  const when = `${would} ${times(rung.length)}, at ${listed(rung)}.`;
  const left = crossed - rung.length;
  if (left > 0)
    return `${when} It leaves out ${left} short ${left === 1 ? "rise" : "rises"}, most likely ${sensor.short}.`;
  return crossed > 1 ? `${when} Wait longer to leave out ${sensor.short}.` : when;
}

function FlatDial({ sensor, limit, reading }: { sensor: Sensor; limit: number; reading: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    if (element)
      drawDial(
        element,
        element.clientWidth / UNIT,
        element.clientHeight / UNIT,
        sensor,
        limit,
        reading,
      );
  });
  return <canvas ref={canvas} className="alarm-flat-dial" />;
}

export function Alarm() {
  const [name, setName] = useState<SensorName>("Freezer");
  const sensor: Sensor = SENSORS[name];
  const [settings, setSettings] = useState(() =>
    Object.fromEntries(
      NAMES.map((each) => [each, { limit: SENSORS[each].limit as number, wait: 0 }]),
    ),
  );
  const { limit, wait } = settings[name];
  const [on, setOn] = useState(true);
  const [at, setAt] = useState(NOW);
  const [pressed, setPressed] = useState(false);
  const [ringing, setRinging] = useState(false);
  const change = (next: Partial<{ limit: number; wait: number }>) =>
    setSettings((all) => ({ ...all, [name]: { ...all[name], ...next } }));

  const day = useMemo(() => yesterday(sensor), [sensor]);
  const rung = useMemo(() => rings(day, limit, wait), [day, limit, wait]);
  const crossed = useMemo(() => rings(day, limit, 0).length, [day, limit]);
  const reading = day[at].value;

  const [parts] = useState<Board["parts"]>({});
  const part = (key: keyof Board["parts"]) => (element: Element | null) => {
    parts[key] = element;
  };
  const gauge = useRef<HTMLDivElement>(null);
  useEffect(() => {
    parts.gauge = gauge.current;
  }, [parts]);
  const drive: Board = {
    sensor,
    choice: NAMES.indexOf(name),
    limit,
    wait,
    on,
    reading,
    pressed,
    ringing,
    parts,
  };
  const board = useRef(drive);
  Object.assign(board.current, drive);

  const paper = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = () => paper.current && drawPaper(paper.current, { day, sensor, limit, rung, at });
    draw();
    document.fonts.ready.then(draw);
    const size = new ResizeObserver(draw);
    if (paper.current) size.observe(paper.current);
    return () => size.disconnect();
  }, [day, sensor, limit, rung, at]);

  const quiet = useRef(0);
  useEffect(() => () => clearTimeout(quiet.current), []);
  const test = () => {
    beep();
    setRinging(true);
    clearTimeout(quiet.current);
    quiet.current = window.setTimeout(() => setRinging(false), 1900);
  };

  const setLimit = (value: number) =>
    change({ limit: clamp(snap(value, sensor.step), sensor.min, sensor.max) });
  const aim = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const { pivot, sweep } = arcOf(box.width / UNIT, box.height / UNIT);
    const angle = Math.atan2(
      event.clientX - box.left - box.width / 2,
      box.top + pivot * UNIT - event.clientY,
    );
    setLimit(sensor.min + ((clamp(angle / sweep, -1, 1) + 1) / 2) * (sensor.max - sensor.min));
  };
  const look = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setAt(Math.round(clamp((event.clientX - box.left - 14) / (box.width - 28)) * NOW));
  };
  const steps = (event: KeyboardEvent, step: number, big: number) => {
    const by = {
      ArrowRight: step,
      ArrowUp: step,
      ArrowLeft: -step,
      ArrowDown: -step,
      PageUp: big,
      PageDown: -big,
    }[event.key];
    if (by) event.preventDefault();
    return by;
  };
  const turn = useRef<{ last: number; at: number } | null>(null);

  return (
    <section
      className="world snip alarm"
      id="alarm"
      aria-labelledby="alarm-name"
      data-kb-depth="off"
    >
      <Scene
        className="alarm-sky"
        setup={(canvas, gl) => createSky(canvas, gl, board.current)}
        flat={null}
      />
      <div className="alarm-plate">
        <Scene
          className="alarm-metal"
          setup={(canvas, gl) => createPlate(canvas, gl, board.current)}
          flat={
            <Into holder={gauge}>
              <FlatDial sensor={sensor} limit={limit} reading={reading} />
            </Into>
          }
        />
        <h2 id="alarm-name">
          Ring when {sensor.place} {wait ? "stays" : "goes"} above{" "}
          <span className="alarm-number">
            <NumberField
              label={`Limit in ${sensor.unit}`}
              visuallyHidden
              value={limit}
              onValueChange={(value) =>
                value !== null && value >= sensor.min && value <= sensor.max && setLimit(value)
              }
              min={sensor.min}
              max={sensor.max}
              step={sensor.step}
              className="x-bare"
            />{" "}
            {sensor.unit}
          </span>
          {wait > 0 && ` for ${minutes(wait)}`}
        </h2>

        <div className="alarm-cell alarm-gauge">
          <div
            ref={gauge}
            className="alarm-dial"
            role="slider"
            tabIndex={0}
            aria-label="Limit"
            aria-valuemin={sensor.min}
            aria-valuemax={sensor.max}
            aria-valuenow={limit}
            aria-valuetext={`${say(limit)} ${sensor.unit}`}
            onKeyDown={(event) => {
              const by = steps(event, sensor.step, sensor.step * 5);
              if (by) setLimit(limit + by);
            }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              aim(event);
            }}
            onPointerMove={(event) =>
              event.currentTarget.hasPointerCapture(event.pointerId) && aim(event)
            }
          />
          <p>Drag the red pointer to set the limit</p>
        </div>

        <div className="alarm-cell alarm-paper">
          <div
            ref={part("paper")}
            className="alarm-chart"
            role="slider"
            tabIndex={0}
            aria-label="Time yesterday"
            aria-valuemin={0}
            aria-valuemax={NOW}
            aria-valuenow={at}
            aria-valuetext={`${clockOf(at)}, ${say(reading)} ${sensor.unit}${reading > limit ? ", over the limit" : ""}`}
            onKeyDown={(event) => {
              const by = steps(event, 10, 60);
              if (by) setAt(clamp(at + by, 0, NOW));
            }}
            onPointerDown={look}
            onPointerMove={look}
            onPointerLeave={() => setAt(NOW)}
          >
            <canvas ref={paper} />
          </div>
          <p className="alarm-result" aria-live="polite">
            {outcome(rung, crossed, sensor, on)}
          </p>
        </div>

        <div className="alarm-cell alarm-sensor">
          <div
            ref={part("knob")}
            className="alarm-knob"
            style={{ "--turn": `${DETENT[NAMES.indexOf(name)]}deg` } as CSSProperties}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
              const angle = turnOf(event, event.currentTarget);
              const next = NAMES[angle < -25 ? 0 : angle > 25 ? 2 : 1];
              if (next !== name) setName(next);
            }}
          />
          <RadioGroup
            label="Sensor"
            visuallyHidden
            value={name}
            onValueChange={(next) => setName(next as SensorName)}
          >
            {NAMES.map((each) => (
              <RadioGroup.Item key={each} value={each}>
                {each}
              </RadioGroup.Item>
            ))}
          </RadioGroup>
        </div>

        <div className="alarm-cell alarm-wait">
          <h3 id="alarm-wait">Wait before ringing</h3>
          <div
            ref={part("encoder")}
            className="alarm-encoder"
            style={{ "--turn": `${wait * 6}deg` } as CSSProperties}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              turn.current = { last: turnOf(event, event.currentTarget), at: wait };
            }}
            onPointerMove={(event) => {
              const grip = turn.current;
              if (!grip) return;
              const angle = turnOf(event, event.currentTarget);
              grip.at = clamp(grip.at + shortest(angle - grip.last) / 6, 0, MAX_WAIT);
              grip.last = angle;
              change({ wait: Math.round(grip.at) });
            }}
            onLostPointerCapture={() => {
              turn.current = null;
            }}
          />
          <div ref={part("lcd")} className="alarm-lcd">
            <NumberField
              label="Wait in minutes"
              visuallyHidden
              value={wait}
              onValueChange={(value) =>
                value !== null && value >= 0 && value <= MAX_WAIT && change({ wait: value })
              }
              min={0}
              max={MAX_WAIT}
              className="x-bare"
            />
            <span aria-hidden="true">minutes</span>
          </div>
        </div>

        <div className="alarm-cell alarm-power">
          <div ref={part("toggle")} className="alarm-toggle" data-on={on ? "" : undefined}>
            <Switch label="Alarm" visuallyHidden checked={on} onCheckedChange={setOn} />
            <span aria-hidden="true">On</span>
            <span aria-hidden="true">Off</span>
          </div>
          <div className="alarm-test">
            <div>
              <i ref={part("lamp")} className="alarm-lamp" data-on={on ? "" : undefined} />
              <span>{on ? "Alarm is on" : "Alarm is off"}</span>
            </div>
            <Button
              ref={part("button")}
              className="alarm-button"
              onClick={test}
              onPointerDown={() => setPressed(true)}
              onPointerUp={() => setPressed(false)}
              onPointerLeave={() => setPressed(false)}
              data-in={pressed ? "" : undefined}
            >
              Hear it
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
