import { Button, CopyableText, Disclosure, Input, NumberField, RadioGroup } from "@kb.ui/react";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { Into } from "../../kit/Into";
import { Scene } from "../../kit/Scene";
import {
  type Chart,
  castOn,
  chartFor,
  fitName,
  inWords,
  leftOut,
  longName,
  MOTIF,
  ROUNDS,
  seedStitch,
  stepOf,
  widthOf,
  writtenOut,
} from "./pattern";
import { createKnitting, type Places, TALL, type Work, YARN, YARNS, type Yarn } from "./scene";
import "./knit.css";

const HEADS = [
  { size: 40, who: "Baby" },
  { size: 50, who: "Child" },
  { size: 56, who: "Adult" },
];
const DYE = ["", "#2b3c86", "#d8436f", "#d0902e"];
/** Stitches in 10 cm. */
const LOOSEST = 12;
const TIGHTEST = 36;
/** Widest a stitch is drawn, in CSS pixels. */
const STITCH = 16;

/** The same chart as plain squares. */
function FlatChart({
  chart,
  across,
  round,
  yarn,
}: {
  chart: Chart;
  across: number;
  round: number;
  yarn: Yarn;
}) {
  const start = chart[0].length / 2 - across / 2;
  const cell = (x: number) => (x + start + chart[0].length) % chart[0].length;
  return (
    <svg viewBox={`0 0 ${across} ${ROUNDS * TALL}`} preserveAspectRatio="none">
      <title>Chart of the band</title>
      <rect
        y={(ROUNDS - round) * TALL}
        width={across}
        height={round * TALL}
        fill={YARN[yarn].color}
      />
      {chart.map((row, at) =>
        Array.from({ length: across }, (_, x) => row[cell(x)]).map((color, x) =>
          color ? (
            <rect
              // biome-ignore lint/suspicious/noArrayIndexKey: a stitch is its position.
              key={`${at}-${x}`}
              x={x + 0.06}
              y={(ROUNDS - 1 - at) * TALL + 0.05}
              width={0.88}
              height={TALL - 0.1}
              fill={at < round ? DYE[color] : "none"}
              stroke={at < round ? "none" : "currentColor"}
              strokeWidth={0.1}
            />
          ) : null,
        ),
      )}
      <rect y={(ROUNDS - round) * TALL - 0.15} width={across} height={0.3} fill="#c98a4b" />
    </svg>
  );
}

export function Knit() {
  const [typed, setTyped] = useState("Molly");
  const [head, setHead] = useState(56);
  const [gauge, setGauge] = useState(22);
  const [yarn, setYarn] = useState<Yarn>("cream");
  const [round, setRound] = useState(17);
  const [pressed, setPressed] = useState(false);
  const [room, setRoom] = useState(80);
  const band = useRef<HTMLDivElement>(null);
  const patch = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const balls = useRef<(HTMLElement | null)[]>([]);

  const cast = castOn(head, gauge);
  const name = fitName(typed, cast);
  const chart = useMemo(() => chartFor(name, cast), [name, cast]);
  // Show the front of the hat; a long name on a phone makes the stitches smaller.
  const across = 2 * Math.ceil(Math.max(room, widthOf(name) + 4) / 2);
  const missing = leftOut(typed);
  const step = round < ROUNDS ? stepOf(chart, round) : null;

  const work: Work = { chart, yarn, round, across, pressed };
  const drive = useRef(work);
  Object.assign(drive.current, work);

  useEffect(() => {
    const element = band.current;
    if (!element) return;
    const watch = new ResizeObserver(() => {
      const wide = element.clientWidth;
      setRoom(wide / Math.min(STITCH, 8 + wide / 160));
    });
    watch.observe(element);
    return () => watch.disconnect();
  }, []);

  const places = (): Places => ({
    band: band.current,
    patch: patch.current,
    button: button.current,
    balls: balls.current,
  });
  const live = useRef<Places>(places());
  useEffect(() => {
    Object.assign(live.current, places());
  });

  return (
    <section className="world snip knit" id="knit" aria-labelledby="knit-name" data-kb-depth="off">
      <Scene
        className="knit-scene"
        setup={(canvas, gl) =>
          createKnitting(canvas, gl, drive.current, live.current, (next) => setRound(next))
        }
        flat={
          <Into holder={band}>
            <FlatChart chart={chart} across={across} round={round} yarn={yarn} />
          </Into>
        }
      />
      <header className="knit-top">
        <h2 id="knit-name">Knit a hat for</h2>
        <Input
          label="Name on the hat"
          visuallyHidden
          value={typed}
          maxLength={12}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setTyped(event.currentTarget.value)}
          className="knit-title"
          style={{ "--letters": Math.max(5, typed.length) } as CSSProperties}
        />
        <div className="knit-size">
          <RadioGroup
            label="Head size"
            visuallyHidden
            value={String(head)}
            onValueChange={(value) => setHead(Number(value))}
            className="knit-heads"
          >
            {HEADS.map(({ size, who }) => (
              <RadioGroup.Item key={size} value={String(size)}>
                {who} <small>{size} cm</small>
              </RadioGroup.Item>
            ))}
          </RadioGroup>
          <NumberField
            label="Stitches in 10 cm"
            value={gauge}
            min={LOOSEST}
            max={TIGHTEST}
            onValueChange={(value) =>
              value !== null && value >= LOOSEST && value <= TIGHTEST && setGauge(value)
            }
            className="x-bare knit-gauge"
          />
          <p className="knit-cast">
            Cast on <b>{cast}</b>
          </p>
        </div>
      </header>

      <div
        ref={band}
        className="knit-band"
        aria-hidden="true"
        style={{ aspectRatio: `${across} / ${ROUNDS * TALL}` }}
      />

      <div ref={patch} className="knit-patch">
        <RadioGroup
          label="Main yarn"
          visuallyHidden
          value={yarn}
          onValueChange={(value) => setYarn(value as Yarn)}
          className="knit-yarns"
        >
          {YARNS.map((each, i) => (
            <RadioGroup.Item key={each} value={each}>
              <i
                ref={(ball) => {
                  balls.current[i] = ball;
                }}
                style={{ background: YARN[each].color }}
              />
              {each}
            </RadioGroup.Item>
          ))}
        </RadioGroup>

        <div className="knit-row">
          {step ? (
            <>
              <h3>
                Round {round + 1} <small>of {ROUNDS}</small>
              </h3>
              <p className="s-said" aria-live="polite">
                Round {round + 1}: {inWords(chart, round, yarn)}.
              </p>
              <div aria-hidden="true">
                {step.runs.length ? (
                  <p className="knit-runs">
                    {step.runs.map((run, i) => (
                      <span
                        // biome-ignore lint/suspicious/noArrayIndexKey: a run is its position.
                        key={i}
                        data-yarn={MOTIF[run.yarn]}
                        style={{ background: run.yarn ? DYE[run.yarn] : YARN[yarn].color }}
                      >
                        {run.count}
                      </span>
                    ))}
                    {step.repeat > 1 && <b>× {step.repeat}</b>}
                  </p>
                ) : (
                  <p className="knit-seed">
                    {seedStitch(round)[0].toUpperCase()}
                    {seedStitch(round).slice(1)}, all the way round
                  </p>
                )}
                <p className="knit-hint">
                  {step.carry
                    ? "Twist the two yarns together every 5 stitches."
                    : step.runs.length
                      ? "Work from right to left."
                      : "This keeps the edge from curling."}
                </p>
              </div>
            </>
          ) : (
            <>
              <h3>The band is done</h3>
              <p className="knit-hint">Knit plain from here and shape the crown as usual.</p>
            </>
          )}
          {missing && (
            <p className="knit-long" role="status">
              There is no pattern for {missing}, so it is left out.
            </p>
          )}
          {longName(typed, cast) && (
            <p className="knit-long" role="status">
              Only {name || "part of the name"} fits on {cast} stitches.
            </p>
          )}
        </div>

        <div className="knit-act">
          <Button
            ref={button}
            className="knit-go"
            onPointerDown={() => setPressed(true)}
            onPointerUp={() => setPressed(false)}
            onPointerLeave={() => setPressed(false)}
            onClick={() => setRound(round < ROUNDS ? round + 1 : 0)}
          >
            {round < ROUNDS ? "Round done" : "Start again"}
          </Button>
          <Button className="s-link" disabled={!round} onClick={() => setRound(round - 1)}>
            Undo a round
          </Button>
          {round < ROUNDS && (
            <Button className="s-link" onClick={() => setRound(ROUNDS)}>
              See it finished
            </Button>
          )}
        </div>
      </div>
      <Disclosure className="knit-all">
        <Disclosure.Trigger>The whole pattern, {ROUNDS} rounds</Disclosure.Trigger>
        <Disclosure.Panel>
          <CopyableText
            value={writtenOut(name, cast, yarn)}
            mono={false}
            format="text"
            appearance="plain"
            copyLabel="Copy the pattern"
          />
        </Disclosure.Panel>
      </Disclosure>
    </section>
  );
}
