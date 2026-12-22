import { Button, NumberField, RadioGroup, ToggleButton, ToggleGroup } from "@kb.ui/react";
import { advanceSprings, createSpring, type Spring } from "@kb.ui/react/motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { Allotment, type Cell } from "../kit/Allotment";
import { clamp } from "../kit/math";
import { useStill } from "../kit/Scene";
import { useProposal } from "../kit/useProposal";
import {
  euro,
  GOALS,
  type Goal,
  leastPay,
  PARTS,
  PAY,
  ROWS,
  reachedIn,
  repay,
  START,
  STEP,
} from "./budget";
import { fitWord, measure, type Widths } from "./type";
import "./elbow.css";

const FONT = '1000 100px "Roboto Flex"';
const SWEEP = 3.2;
type Shares = Readonly<Record<string, number>>;

/** Springs keep the shares elastic; `lean` is how hard each word is being shoved. */
function useElastic(shares: Shares, holding: boolean) {
  const still = useStill();
  const springs = useRef<Record<string, { share: Spring; lean: Spring }> | null>(null);
  springs.current ??= Object.fromEntries(
    Object.entries(shares).map(([id, share]) => [
      id,
      { share: createSpring(share, [210, 15]), lean: createSpring(0, [150, 11]) },
    ]),
  );
  const [pose, setPose] = useState<{ drawn: Shares; lean: Shares }>({ drawn: shares, lean: {} });
  useEffect(() => {
    const all = Object.entries(springs.current ?? {});
    const total = Object.values(shares).reduce((sum, share) => sum + share, 0);
    let request = 0;
    let last = performance.now();
    const step = (now: number) => {
      const seconds = Math.min(0.032, (now - last) / 1000);
      last = now;
      for (const [id, part] of all) {
        const before = part.share.x;
        part.share.target = shares[id];
        if (holding || still) {
          part.share.x = shares[id];
          part.share.v = 0;
        } else advanceSprings([part.share], seconds, still);
        if (!still) part.lean.v += ((part.share.x - before) / total) * 620;
        advanceSprings([part.lean], seconds, still);
      }
      setPose({
        drawn: Object.fromEntries(all.map(([id, part]) => [id, Math.max(1, part.share.x)])),
        lean: Object.fromEntries(all.map(([id, part]) => [id, clamp(part.lean.x, -1.6, 1.6)])),
      });
      const busy = ({ share, lean }: { share: Spring; lean: Spring }) =>
        (Math.abs(share.x - share.target) + Math.abs(share.v)) / total +
          (Math.abs(lean.x) + Math.abs(lean.v)) / 24 >
        0.0004;
      if (all.some(([, part]) => busy(part))) request = requestAnimationFrame(step);
    };
    request = requestAnimationFrame(step);
    return () => cancelAnimationFrame(request);
  }, [shares, holding, still]);
  return still ? { drawn: shares, lean: {} as Shares } : pose;
}

/** How much of the pay has been handed out, 0 to 1. */
function usePaid(committed: boolean) {
  const still = useStill();
  const [paid, setPaid] = useState(0);
  const now = useRef(0);
  useEffect(() => {
    if (still) {
      now.current = committed ? 1 : 0;
      setPaid(now.current);
      return;
    }
    let request = 0;
    let last = performance.now();
    const step = (time: number) => {
      const seconds = Math.min(0.05, (time - last) / 1000);
      last = time;
      // Payday takes a while; taking it back does not.
      now.current = clamp(now.current + (committed ? 1 / SWEEP : -1 / 0.4) * seconds);
      setPaid(now.current);
      if (now.current !== (committed ? 1 : 0)) request = requestAnimationFrame(step);
    };
    request = requestAnimationFrame(step);
    return () => cancelAnimationFrame(request);
  }, [committed, still]);
  return paid;
}

function Word({
  text,
  widths,
  weight,
  width,
  height,
  lean,
}: {
  text: string;
  widths: Widths;
  weight: 250 | 1000;
  width: number;
  height: number;
  lean: number;
}) {
  const cut = fitWord(widths[weight], text.length, width, height);
  // Tall words tip less, or their tops would leave the box.
  const tip = (Math.atan((lean * 26) / Math.max(60, height)) * 180) / Math.PI;
  return (
    <svg className="elbow-word" width={width} height={height} aria-hidden="true">
      <text
        transform={`translate(${(-Math.tan((tip * Math.PI) / 180) * height) / 2} ${height}) skewX(${-tip}) scale(${cut.stretch} 1)`}
        style={{
          fontSize: cut.size,
          letterSpacing: cut.spacing,
          fontVariationSettings: `"wdth" ${cut.width.toFixed(1)},"wght" ${weight},"opsz" 144`,
        }}
      >
        {text}
      </text>
    </svg>
  );
}

function Block({
  cell,
  widths,
  paid,
  lean,
  pay,
  fixed,
}: {
  cell: Cell;
  widths: Widths;
  paid: number;
  lean: number;
  pay: number;
  fixed: boolean;
}) {
  const pad = clamp(Math.min(cell.width, cell.height) * 0.075, 4, 16);
  const side = cell.width > 560 ? 128 : 0;
  const top = side || cell.height < 74 ? 0 : 28;
  const inset = side ? 16 : pad;
  const width = Math.max(4, cell.width - inset * 2 - side);
  const height = Math.max(4, cell.height - pad * 2 - top);
  const text = cell.id.toUpperCase();
  const layer = (weight: 250 | 1000) => (
    <>
      {(side > 0 || top > 0) && (
        <span
          className="elbow-sum"
          data-top={top ? "" : undefined}
          style={{ left: inset, top: pad }}
        >
          {euro(Math.round(cell.share / STEP) * STEP)}
          {cell.width > 112 && <small>{Math.round((cell.share / pay) * 100)}%</small>}
          {fixed && <i />}
        </span>
      )}
      <span className="elbow-seat" style={{ left: inset + side, top: pad + top }}>
        <Word
          text={text}
          widths={widths}
          weight={weight}
          width={width}
          height={height}
          lean={lean}
        />
      </span>
    </>
  );
  return (
    <>
      <span className="elbow-layer">{layer(250)}</span>
      {paid > 0 && (
        <span
          className="elbow-layer"
          data-paid
          style={{ clipPath: `inset(0 ${(1 - paid) * 100}% 0 0)` }}
        >
          {layer(1000)}
        </span>
      )}
      {paid > 0 && paid < 1 && <span className="elbow-now" style={{ left: `${paid * 100}%` }} />}
    </>
  );
}

const title = (id: string) => PARTS.find((part) => part.id === id)?.label ?? id;

export function Elbow() {
  const [plan, change] = useProposal<{
    shares: Readonly<Record<string, number>>;
    fixed: readonly string[];
    goal: Goal;
  }>({ shares: START, fixed: ["rent"], goal: "Emergency fund" });
  const { shares, fixed, goal, committed } = plan;
  const [widths, setWidths] = useState<Record<string, Widths> | null>(null);
  const [holding, setHolding] = useState(false);
  const { drawn, lean } = useElastic(shares, holding);
  const paid = usePaid(committed);

  useEffect(() => {
    let live = true;
    document.fonts.load(FONT, "RENTFOODBILLS").finally(() => {
      if (live)
        setWidths(Object.fromEntries(PARTS.map(({ id }) => [id, measure(id.toUpperCase())])));
    });
    return () => {
      live = false;
    };
  }, []);

  const parts = useMemo(
    () => PARTS.map((part) => (fixed.includes(part.id) ? { ...part, give: 0 } : part)),
    [fixed],
  );
  const pay = Object.values(shares).reduce((sum, share) => sum + share, 0);
  const order: readonly string[] = ROWS.flat();
  const share = (id: string) => {
    const before = order.slice(0, order.indexOf(id)).reduce((sum, other) => sum + shares[other], 0);
    return clamp((paid * pay - before) / shares[id]);
  };
  const monthly = Math.round(shares.save / STEP) * STEP;
  const { months, month } = reachedIn(GOALS[goal], monthly, new Date());
  const far = months > 480;
  const count = months === 1 ? "One payment" : `${months} payments`;
  const done = committed && paid >= 1;

  return (
    <section
      className="world elbow"
      id="elbow"
      aria-labelledby="elbow-name"
      data-state={committed ? "committed" : "proposed"}
      data-kb-depth="off"
    >
      <header className="elbow-head">
        <h2 id="elbow-name">Split your pay</h2>
        <div className="elbow-line">
          <div className="elbow-pay">
            <span aria-hidden="true">I bring home</span>
            <span className="elbow-amount">
              <b aria-hidden="true">€</b>
              <NumberField
                label="Monthly pay in euros"
                visuallyHidden
                value={Math.round(pay)}
                onValueChange={(value) =>
                  value !== null &&
                  value >= leastPay(parts, shares) &&
                  value <= PAY.most &&
                  change({ shares: repay(parts, shares, value) })
                }
                // Steps count from here, so it has to be a round amount too.
                min={Math.ceil(leastPay(parts, shares) / PAY.step) * PAY.step}
                max={PAY.most}
                step={PAY.step}
                className="x-bare elbow-number"
              />
            </span>
            <span aria-hidden="true">a month</span>
          </div>
          <RadioGroup
            label="Saving for"
            value={goal}
            onValueChange={(next) => change({ goal: next as Goal })}
            className="elbow-goals"
          >
            {Object.entries(GOALS).map(([name, amount]) => (
              <RadioGroup.Item key={name} value={name}>
                {name}, {euro(amount)}
              </RadioGroup.Item>
            ))}
          </RadioGroup>
        </div>
        <div className="elbow-side">
          <p className="elbow-word-state">
            {committed && !done
              ? `${euro(paid * pay)} of ${euro(pay)}`
              : `${euro(GOALS[goal])} ${far ? "in over 40 years" : `by ${month}`}`}
          </p>
          <p aria-live="polite">
            {done
              ? `Set a standing order for ${euro(monthly)} on payday. ${count} and you’re there.`
              : `${count} of ${euro(monthly)}. Save more to get there sooner.`}
          </p>
        </div>
        <Button size="lg" onClick={() => change("commit")}>
          Use this budget
        </Button>
      </header>
      <div className="elbow-fixed">
        <span id="elbow-fixed-name">Can’t change</span>
        <ToggleGroup
          aria-labelledby="elbow-fixed-name"
          value={fixed}
          onValueChange={(next) => change({ fixed: next })}
        >
          {order.map((id) => (
            <ToggleButton key={id} value={id}>
              {title(id)}
            </ToggleButton>
          ))}
        </ToggleGroup>
        <p>Drag an edge to give something more. Whatever isn’t fixed makes room for it.</p>
      </div>
      <Allotment
        className="elbow-pot"
        label="One month’s pay"
        parts={parts}
        rows={ROWS}
        shares={shares}
        onSharesChange={(next) => change({ shares: next })}
        step={STEP}
        formatShare={(amount) => `${amount} euros, ${Math.round((amount / pay) * 100)} percent`}
        drawn={drawn}
        onHoldChange={setHolding}
      >
        {(cell) =>
          widths && (
            <Block
              cell={cell}
              widths={widths[cell.id]}
              paid={share(cell.id)}
              lean={lean[cell.id] ?? 0}
              pay={pay}
              fixed={fixed.includes(cell.id)}
            />
          )
        }
      </Allotment>
    </section>
  );
}
