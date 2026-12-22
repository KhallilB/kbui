import { Button, RadioGroup } from "@kb.ui/react";
import { useEffect, useRef, useState } from "react";
import { Into } from "../../kit/Into";
import { clamp } from "../../kit/math";
import { Ruler } from "../../kit/Ruler";
import { Scene } from "../../kit/Scene";
import { createDeck, type Machine, type Places, SOUNDS, TAPES } from "./scene";
import { createPlayer, type Sound } from "./sound";
import { drawPath, pathFor, SUPPLY, TAKE_UP } from "./tape";
import {
  clockAt,
  fadeOf,
  HUB,
  inTime,
  LONGEST,
  loudness,
  minutesFor,
  radiusOf,
  SHORTEST,
  STEP,
} from "./timer";
import "./sleep.css";

const NAMES: Record<Sound, string> = { rain: "Rain", fan: "Fan", sea: "Sea" };
const MINUTE = 60_000;
/** How long the end lasts when you ask to hear it. */
const PREVIEW = 20_000;

/** The threading diagram printed inside a tape machine's lid. */
function FlatDeck({ left, gone, sound }: { left: number; gone: number; sound: Sound }) {
  const [full, empty] = [radiusOf(left), radiusOf(gone)];
  const reel = ([x, y]: readonly [number, number], r: number) => (
    <>
      <circle cx={x} cy={-y} r={r} fill={TAPES[sound].stock} />
      <circle cx={x} cy={-y} r={HUB} fill="#c9c2b2" />
      <circle cx={x} cy={-y} r={1.6} fill="#1f4538" />
    </>
  );
  return (
    <svg viewBox="-22 -17 46 34">
      <title>Tape machine</title>
      {reel(SUPPLY, full)}
      {reel(TAKE_UP, empty)}
      <rect x={-5} y={9.4} width={12} height={3.4} rx={0.4} fill="#c9c2b2" />
      <path
        d={drawPath(pathFor(full, empty, 0, 0))}
        fill="none"
        stroke={TAPES[sound].lead}
        strokeWidth={0.35}
      />
    </svg>
  );
}

export function Sleep() {
  const [sound, setSound] = useState<Sound>("rain");
  const [minutes, setMinutes] = useState(45);
  const [play, setPlay] = useState<{ ends: number; fade: number } | null>(null);
  const [now, setNow] = useState(Date.now);
  const [pressed, setPressed] = useState(false);
  const [finished, setFinished] = useState(false);
  const player = useRef<ReturnType<typeof createPlayer> | null>(null);
  const live = useRef({ minutes, play });
  live.current = { minutes, play };
  const places = useRef<Places>({
    room: null,
    stage: null,
    reel: null,
    strip: null,
    rack: null,
    boxes: [],
    ruler: null,
    button: null,
  });
  const boxes = useRef<(HTMLElement | null)[]>([]);
  const stage = useRef<HTMLDivElement>(null);

  const left = play ? clamp((play.ends - now) / MINUTE, 0, minutes) : minutes;

  function setTime(next: number) {
    const { minutes: before, play: current } = live.current;
    if (next === before) return;
    setFinished(false);
    setMinutes(next);
    if (current) {
      const ends = Math.max(Date.now() + MINUTE / 2, current.ends + (next - before) * MINUTE);
      setPlay({ ends, fade: fadeOf(next) * MINUTE });
    }
  }
  function stop(done: boolean) {
    player.current?.stop();
    player.current = null;
    setPlay(null);
    setFinished(done);
  }
  const stopRef = useRef(stop);
  stopRef.current = stop;
  function start() {
    player.current = createPlayer(sound);
    setFinished(false);
    setNow(Date.now());
    setPlay({ ends: Date.now() + minutes * MINUTE, fade: fadeOf(minutes) * MINUTE });
  }

  useEffect(() => {
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (!play) return;
      player.current?.volume(loudness(play.ends - time, play.fade));
      if (time >= play.ends) stopRef.current(true);
    };
    tick();
    const timer = setInterval(tick, play ? 250 : 5000);
    return () => clearInterval(timer);
  }, [play]);
  useEffect(() => () => player.current?.stop(), []);

  const drive: Machine = {
    sound,
    minutes,
    playing: Boolean(play),
    pressed,
    left: () => {
      const { minutes: total, play: current } = live.current;
      return current ? clamp((current.ends - Date.now()) / MINUTE, 0, total) : total;
    },
    onWind: (next) => setTime(next),
  };
  const machine = useRef(drive);
  Object.assign(machine.current, drive);
  useEffect(() => {
    places.current.boxes = boxes.current;
    places.current.stage = stage.current;
  });
  const put =
    (name: "room" | "reel" | "strip" | "rack" | "ruler" | "button") =>
    (element: HTMLElement | null) => {
      places.current[name] = element;
    };

  const ends = clockAt(play ? play.ends : now + minutes * MINUTE);
  const fading = play && play.ends - now < play.fade;

  return (
    <section
      ref={put("room")}
      className="world snip sleep"
      id="sleep"
      aria-labelledby="sleep-name"
      data-kb-depth="off"
    >
      <Scene
        className="sleep-scene"
        setup={(canvas, gl) => createDeck(canvas, gl, machine.current, places.current)}
        flat={
          <Into holder={stage}>
            <FlatDeck left={left} gone={minutes - left} sound={sound} />
          </Into>
        }
      />
      <div ref={stage} className="sleep-stage" aria-hidden="true" />
      <div ref={put("reel")} className="sleep-reel" aria-hidden="true" />
      <h2 id="sleep-name" className="sleep-name">
        Quiet by <span>{ends}</span>
      </h2>

      <div ref={put("strip")} className="sleep-strip">
        <div className="sleep-time">
          <p>
            <b>{inTime(left).split(" ")[0]}</b> {inTime(left).split(" ")[1]}
            {play ? " left" : ""}
          </p>
          <div ref={put("ruler")} className="sleep-ruler">
            <Ruler
              label="Minutes to play"
              value={minutes}
              onValueChange={(next) => setTime(minutesFor(next))}
              min={SHORTEST}
              max={LONGEST}
              step={STEP}
              major={3}
              pixelsPerStep={26}
              valueText={`${minutes} minutes, quiet by ${ends}`}
            />
          </div>
        </div>
        <div ref={put("rack")} className="sleep-rack">
          <RadioGroup
            label="Sound"
            visuallyHidden
            value={sound}
            onValueChange={(value) => {
              setSound(value as Sound);
              player.current?.play(value as Sound);
            }}
          >
            {SOUNDS.map((each, i) => (
              <RadioGroup.Item key={each} value={each}>
                <span
                  ref={(element) => {
                    boxes.current[i] = element?.closest("label") ?? null;
                  }}
                >
                  {NAMES[each]}
                </span>
              </RadioGroup.Item>
            ))}
          </RadioGroup>
        </div>
        <div className="sleep-act">
          <Button
            ref={put("button")}
            className="sleep-go"
            onPointerDown={() => setPressed(true)}
            onPointerUp={() => setPressed(false)}
            onPointerLeave={() => setPressed(false)}
            onClick={() => (play ? stop(false) : start())}
            data-lit={play ? "" : undefined}
          >
            {play ? "Stop" : `Play ${NAMES[sound].toLowerCase()}`}
          </Button>
          <p aria-live="polite">
            {play
              ? fading
                ? "Fading out."
                : "Playing."
              : finished
                ? "Finished, and wound back for tomorrow."
                : `Fades out over the last ${inTime(fadeOf(minutes))}.`}
          </p>
          {play && !fading && (
            <Button
              className="s-link"
              onClick={() => setPlay({ ends: Date.now() + PREVIEW, fade: PREVIEW * 0.9 })}
            >
              Hear how it ends
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
