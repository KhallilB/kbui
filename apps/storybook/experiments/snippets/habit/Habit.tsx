import { Button, Input, RadioGroup, ToggleButton, ToggleGroup } from "@kb.ui/react";
import { type CSSProperties, useRef, useState } from "react";
import { Into } from "../../kit/Into";
import { Scene } from "../../kit/Scene";
import { DAYS, daysOf, tallyOf } from "./days";
import { createBowl, type Pot, WARE, type Ware } from "./scene";
import "./habit.css";

interface Habit {
  name: string;
  ware: Ware;
  missed: ReadonlySet<number>;
  today: number;
  doneToday: boolean;
}
const START: Habit[] = [
  {
    name: "Read ten pages",
    ware: "celadon",
    missed: new Set([5, 11, 12]),
    today: 16,
    doneToday: false,
  },
  { name: "Stretch", ware: "amber", missed: new Set([3]), today: 6, doneToday: false },
  { name: "Call home", ware: "plum", missed: new Set([2, 9, 15, 23]), today: 26, doneToday: false },
];
const SAID = { done: "done", missed: "missed", today: "today, not done yet", ahead: "ahead" };
const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

/** A cut through the bowl: clay, with glaze down to where you have got to. */
function FlatBowl({ share, mends, ware }: { share: number; mends: number; ware: Ware }) {
  const { clay, deep } = WARE[ware];
  const shape = "M40 20H360C352 130 300 214 246 226V252H154V226C100 214 48 130 40 20Z";
  return (
    <svg viewBox="0 0 400 272">
      <title>Bowl</title>
      <clipPath id="habit-bowl">
        <path d={shape} />
      </clipPath>
      <path d={shape} fill={clay} />
      <g clipPath="url(#habit-bowl)">
        <rect width="400" height={20 + share * 206} fill={deep} />
        {[
          "M96 0L120 90L92 150L130 260",
          "M300 0L276 70L304 140L268 260",
          "M200 0L186 80L214 160L196 260",
          "M40 90L150 110L250 92L380 116",
        ]
          .slice(0, mends)
          .map((path) => (
            <path key={path} d={path} fill="none" stroke="#e8b84c" strokeWidth="5" />
          ))}
      </g>
      <path d={shape} fill="none" stroke="#efe4d2" strokeWidth="3" />
    </svg>
  );
}

export function Habit() {
  const [habits, setHabits] = useState(START);
  const [at, setAt] = useState(0);
  const [firings, setFirings] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const habit = habits[at];
  const { name, ware, missed, today, doneToday } = habit;
  const change = (next: Partial<Habit>) =>
    setHabits((all) => all.map((each, i) => (i === at ? { ...each, ...next } : each)));

  const days = daysOf(missed, today, doneToday);
  const tally = tallyOf(days);
  const last = today === DAYS - 1;
  const finished = last && doneToday;

  const pot: Pot = { ware, share: tally.share, mends: tally.mends, weeks: tally.weeks, firings };
  const drive = useRef(pot);
  Object.assign(drive.current, pot);

  const finishToday = () => {
    change({ doneToday: true });
    setFirings((count) => count + 1);
  };
  const correct = (values: string[]) => {
    const done = new Set(values.map(Number));
    const next = new Set<number>();
    for (let day = 0; day < today; day++) if (!done.has(day)) next.add(day);
    if (done.has(today) && !doneToday) setFirings((count) => count + 1);
    change({ missed: next, doneToday: done.has(today) });
  };
  const gaps = `${plural(tally.mends, "gap")} mended`;

  return (
    <section
      className="world snip habit"
      id="habit"
      aria-labelledby="habit-name"
      data-kb-depth="off"
      style={{ "--glaze": WARE[ware].tile } as CSSProperties}
    >
      <Scene
        className="habit-scene"
        setup={(canvas, gl) => createBowl(canvas, gl, drive.current, () => stage.current)}
        flat={
          <Into holder={stage}>
            <FlatBowl share={tally.share} mends={tally.mends} ware={ware} />
          </Into>
        }
      />
      <div ref={stage} className="habit-stage" aria-hidden="true" />

      <div className="habit-side">
        <h2 id="habit-name" className="habit-lead">
          Keep it up for {DAYS} days
        </h2>
        <Input
          label="Your habit"
          visuallyHidden
          value={name}
          maxLength={22}
          onChange={(event) => change({ name: event.currentTarget.value })}
          className="habit-title"
        />
        <p className="habit-count" aria-live="polite">
          <b>
            {tally.done} of {DAYS}
          </b>{" "}
          {finished
            ? `Finished${tally.mends ? `, with ${gaps}` : ", without a gap"}. It’s yours to keep.`
            : tally.open
              ? "You missed yesterday. Do it today and the crack is mended with gold."
              : tally.mends
                ? `${gaps} with gold. A missed day never sends you back to zero.`
                : "Not a single gap yet."}
        </p>
        <div className="habit-act">
          {doneToday ? (
            <>
              {!last && (
                <Button
                  className="habit-go"
                  onClick={() => change({ today: today + 1, doneToday: false })}
                >
                  Go to tomorrow
                </Button>
              )}
              <Button className="s-link" onClick={() => change({ doneToday: false })}>
                Undo today
              </Button>
            </>
          ) : (
            <>
              <Button className="habit-go" onClick={finishToday}>
                Done today
              </Button>
              {!last && (
                <Button
                  className="s-link"
                  onClick={() => change({ missed: new Set([...missed, today]), today: today + 1 })}
                >
                  I missed it
                </Button>
              )}
            </>
          )}
        </div>
        <RadioGroup
          label="Habits"
          visuallyHidden
          value={String(at)}
          onValueChange={(value) => setAt(Number(value))}
          className="habit-list"
        >
          {habits.map((each, i) => (
            <RadioGroup.Item key={each.ware} value={String(i)}>
              <span style={{ "--glaze": WARE[each.ware].tile } as CSSProperties}>
                {each.name || "No name yet"}
              </span>
            </RadioGroup.Item>
          ))}
        </RadioGroup>
      </div>

      <ToggleGroup
        aria-label="Days. Press a day to correct it"
        value={days.flatMap((day, i) => (day === "done" ? [String(i)] : []))}
        onValueChange={correct}
        className="habit-days"
      >
        {days.map((day, i) => (
          <ToggleButton
            // biome-ignore lint/suspicious/noArrayIndexKey: a day is its position.
            key={i}
            value={String(i)}
            disabled={day === "ahead"}
            aria-label={`Day ${i + 1}, ${SAID[day]}`}
            data-day={day}
          >
            {i + 1}
          </ToggleButton>
        ))}
      </ToggleGroup>
    </section>
  );
}
