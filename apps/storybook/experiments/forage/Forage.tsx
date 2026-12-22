import { Button, NumberField, RadioGroup, Switch, Table } from "@kb.ui/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clamp } from "../kit/math";
import { Point } from "../kit/Point";
import { Scene } from "../kit/Scene";
import { useProposal } from "../kit/useProposal";
import { type Box, createNetwork, inBox, type Land, SEARCH, SETTLE, type Spot } from "./network";
import { type PipePlan, planPipes } from "./pipes";
import { createForage, type Dish } from "./scene";
import "./forage.css";

/** Litres a minute each bed takes. */
const BEDS = [
  { name: "Tomatoes", need: 6 },
  { name: "Beans", need: 4 },
  { name: "Herbs", need: 2 },
  { name: "Roses", need: 5 },
  { name: "Salad", need: 3 },
  { name: "Squash", need: 5 },
  { name: "Berries", need: 4 },
] as const;
const NEEDS = BEDS.map(({ need }) => need);
/** The tap, then the beds, then the patio's centre and size, as shares of the plot. */
const GARDENS = {
  "Long garden": {
    area: 340,
    spots: [
      [0.07, 0.52],
      [0.22, 0.62],
      [0.37, 0.74],
      [0.49, 0.2],
      [0.55, 0.9],
      [0.64, 0.12],
      [0.74, 0.6],
      [0.93, 0.45],
    ],
    patio: [0.555, 0.5, 0.14, 0.26],
  },
  Courtyard: {
    area: 80,
    spots: [
      [0.48, 0.12],
      [0.12, 0.5],
      [0.27, 0.68],
      [0.63, 0.2],
      [0.42, 0.88],
      [0.78, 0.42],
      [0.68, 0.84],
      [0.93, 0.55],
    ],
    patio: [0.52, 0.52, 0.2, 0.3],
  },
  Allotment: {
    area: 220,
    spots: [
      [0.93, 0.5],
      [0.08, 0.56],
      [0.22, 0.52],
      [0.24, 0.72],
      [0.5, 0.14],
      [0.52, 0.84],
      [0.66, 0.24],
      [0.7, 0.74],
    ],
    patio: [0.46, 0.5, 0.1, 0.22],
  },
} as const;
type Garden = keyof typeof GARDENS;
const FLOW = { min: 6, max: 30 };
/** Half the size of a label, plus the slime that pools round it. */
const REACH = { x: 60, y: 42 };
/** Spare pipe to buy, for cuts and corners. */
const SPARE = 1.1;
const list = new Intl.ListFormat("en-GB");

interface Ground {
  width: number;
  height: number;
  field: Box;
  blocks: Box[];
}

/** Measures every element marked `data-ground`; the network grows round them. */
function useGround(root: { current: HTMLElement | null }, field: { current: HTMLElement | null }) {
  const [ground, setGround] = useState<Ground | null>(null);
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let key = "";
    const measure = () => {
      const from = element.getBoundingClientRect();
      const box = (target: Element): Box => {
        const rect = target.getBoundingClientRect();
        return {
          x: Math.round(rect.x - from.x),
          y: Math.round(rect.y - from.y),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
      };
      if (!field.current) return;
      const next = {
        width: element.clientWidth,
        height: element.clientHeight,
        field: box(field.current),
        blocks: [...element.querySelectorAll("[data-ground]")].map(box),
      };
      if (JSON.stringify(next) === key) return;
      key = JSON.stringify(next);
      setGround(next);
    };
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    for (const block of element.querySelectorAll("[data-ground]")) watch.observe(block);
    document.fonts.ready.then(measure);
    return () => watch.disconnect();
  }, [root, field]);
  return ground;
}

/** Moves a thing off the words, the patio, the page edge and its neighbours. */
function settleSpot(ground: Ground, patio: Box, [x, y]: Spot, others: readonly Spot[]): Spot {
  const { field } = ground;
  const walls = [
    ...ground.blocks,
    patio,
    ...others.map(([ox, oy]) => ({ x: ox - 34, y: oy - 12, width: 68, height: 24 })),
  ];
  let at: [number, number] = [x, y];
  for (let round = 0; round < 6; round++) {
    at = [
      clamp(at[0], field.x + REACH.x, field.x + field.width - REACH.x),
      clamp(at[1], field.y + REACH.y, field.y + field.height - REACH.y),
    ];
    const wall = walls.find((box) =>
      inBox(
        {
          x: box.x - REACH.x,
          y: box.y - REACH.y,
          width: box.width + REACH.x * 2,
          height: box.height + REACH.y * 2,
        },
        at[0],
        at[1],
      ),
    );
    if (!wall) break;
    const ways: [number, number][] = [
      [wall.x - REACH.x - 1, at[1]],
      [wall.x + wall.width + REACH.x + 1, at[1]],
      [at[0], wall.y - REACH.y - 1],
      [at[0], wall.y + wall.height + REACH.y + 1],
    ];
    const open = ways.filter(
      ([wx, wy]) =>
        wx >= field.x + REACH.x - 1 &&
        wx <= field.x + field.width - REACH.x + 1 &&
        wy >= field.y + REACH.y - 1 &&
        wy <= field.y + field.height - REACH.y + 1,
    );
    const from = at;
    at = (open.length ? open : ways).sort(
      (a, b) =>
        Math.hypot(a[0] - from[0], a[1] - from[1]) - Math.hypot(b[0] - from[0], b[1] - from[1]),
    )[0];
  }
  return at;
}

/** The pipes themselves, drawn inside the veins once there is something to buy. */
function Pipes({ plan, land }: { plan: PipePlan; land: Land }) {
  return (
    <svg className="forage-pipes" viewBox={`0 0 ${land.width} ${land.height}`} aria-hidden="true">
      {plan.runs.map(({ size, path }) => (
        <path key={size} data-size={size} d={path} />
      ))}
    </svg>
  );
}

/** The same answer as a plain map: every bed joined to the tap once it is planned. */
function FlatForage({ dish }: { dish: Dish }) {
  const { land, spots, flow, pixelsPerMetre, committed, report } = dish;
  const tell = useRef(report);
  tell.current = report;
  useEffect(() => {
    if (!land || !committed) return;
    const network = createNetwork(land);
    network.place(spots);
    let steps = 0;
    const timer = setInterval(() => {
      for (const end = performance.now() + 10; performance.now() < end && steps < 420; steps++) {
        if (steps === 300 && network.shorten()) return;
        network.step(steps < 60 ? SEARCH : SETTLE);
      }
      if (steps < 420) return;
      clearInterval(timer);
      network.relax(200);
      tell.current(planPipes(network.veins(), land.needs, flow, pixelsPerMetre));
    }, 16);
    return () => clearInterval(timer);
  }, [land, spots, flow, pixelsPerMetre, committed]);
  if (!land) return null;
  const { patio } = land;
  return (
    <svg className="forage-flat" viewBox={`0 0 ${land.width} ${land.height}`}>
      <title>Plan of the garden</title>
      <rect
        data-keep={patio.keep ? "" : undefined}
        x={patio.x}
        y={patio.y}
        width={patio.width}
        height={patio.height}
      />
    </svg>
  );
}

export function Forage() {
  const [plan, change] = useProposal<{
    garden: Garden;
    flow: number;
    keep: boolean;
    moved: Partial<Record<number, Spot>>;
  }>({ garden: "Long garden", flow: 15, keep: false, moved: {} });
  const { garden, flow, keep, moved, committed } = plan;
  const root = useRef<HTMLElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const ground = useGround(root, field);
  const [built, setBuilt] = useState<PipePlan | null>(null);
  if (!committed && built) setBuilt(null);

  const patio = useMemo(() => {
    if (!ground) return null;
    const [x, y, width, height] = GARDENS[garden].patio;
    const wide = width * ground.field.width * (ground.width < 700 ? 1.9 : 1);
    return {
      x: ground.field.x + x * ground.field.width - wide / 2,
      y: ground.field.y + (y - height / 2) * ground.field.height,
      width: wide,
      height: height * ground.field.height * (ground.width < 700 ? 0.7 : 1),
      keep,
    };
  }, [ground, garden, keep]);

  // Positions are shares of the plot, so things keep their places when the page is resized.
  const spots = useMemo(() => {
    if (!ground || !patio) return [];
    const placed: Spot[] = [];
    for (const [i, home] of GARDENS[garden].spots.entries()) {
      const [x, y] = moved[i] ?? home;
      placed.push(
        settleSpot(
          ground,
          patio,
          [ground.field.x + x * ground.field.width, ground.field.y + y * ground.field.height],
          placed,
        ),
      );
    }
    return placed;
  }, [ground, patio, garden, moved]);

  const land = useMemo<Land | null>(() => {
    if (!ground || !patio) return null;
    return {
      width: ground.width,
      height: ground.height,
      blocks: ground.blocks,
      spots: GARDENS[garden].spots.map(
        ([x, y]): Spot => [
          ground.field.x + x * ground.field.width,
          ground.field.y + y * ground.field.height,
        ],
      ),
      needs: NEEDS,
      patio,
      // The same number of nodes on any screen, so the mould behaves the same everywhere.
      gap: clamp(27 * Math.sqrt((ground.width * ground.height) / 1_296_000), 22, 46),
    };
  }, [ground, patio, garden]);
  const pixelsPerMetre = ground
    ? Math.sqrt((ground.field.width * ground.field.height) / GARDENS[garden].area)
    : 1;

  const report = useCallback<Dish["report"]>(
    (next) =>
      setBuilt((now) =>
        now?.runs.every((run, i) => run.path === next.runs[i]?.path) ? now : next,
      ),
    [],
  );
  const dish = useRef<Dish>({
    land: null,
    version: 0,
    spots: [],
    flow,
    pixelsPerMetre,
    committed: false,
    report,
  });
  if (dish.current.land !== land) dish.current.version++;
  Object.assign(dish.current, { land, spots, flow, pixelsPerMetre, committed });

  const ready = committed && built ? built : null;
  const share = (at: number, axis: 0 | 1) => {
    if (!ground) return 0;
    const { x, y, width, height } = ground.field;
    return axis ? (at - y) / height : (at - x) / width;
  };
  const metres = (pixels: number) => (pixels / pixelsPerMetre).toFixed(1);
  const fromTap = (x: number, y: number) => {
    const [right, down] = [x - spots[0][0], y - spots[0][1]];
    return `${metres(Math.abs(right))} metres ${right < 0 ? "left of" : "right of"} and ${metres(Math.abs(down))} metres ${down < 0 ? "above" : "below"} the tap`;
  };
  const fromCorner = (x: number, y: number) =>
    ground
      ? `${metres(x - ground.field.x)} metres from the left and ${metres(y - ground.field.y)} from the top`
      : "";
  const bar = garden === "Courtyard" ? 1 : 2;
  return (
    <section
      ref={root}
      className="world forage"
      id="forage"
      aria-labelledby="forage-name"
      data-state={committed ? "committed" : "proposed"}
      data-kb-depth="off"
    >
      <Scene
        className="forage-scene"
        setup={(canvas, gl) => createForage(canvas, gl, dish.current)}
        flat={<FlatForage dish={{ ...dish.current }} />}
      />
      {ready && land && <Pipes plan={ready} land={land} />}
      <header className="forage-intro">
        <h2 id="forage-name" data-ground>
          Water the
          <br />
          garden
        </h2>
        <p data-ground>
          Put the tap and the beds where yours are. The slime mould looks everywhere, then keeps
          just enough pipe to reach every bed.
        </p>
      </header>
      <div className="forage-flow" data-ground>
        <NumberField
          label="Litres a minute from the tap"
          visuallyHidden
          value={flow}
          onValueChange={(value) =>
            value !== null && value >= FLOW.min && value <= FLOW.max && change({ flow: value })
          }
          {...FLOW}
          className="forage-number"
        />
        <p>litres a minute: your tap fills a 10-litre bucket in {Math.round(600 / flow)} seconds</p>
      </div>
      <div className="forage-field" ref={field}>
        {spots.map(([x, y], i) => {
          const bed = BEDS[i - 1];
          return (
            <Point
              key={bed?.name ?? "Tap"}
              className="forage-spot"
              label={bed?.name ?? "Tap"}
              x={share(x, 0)}
              y={share(y, 1)}
              valueText={bed ? `${bed.need} litres a minute, ${fromTap(x, y)}` : fromCorner(x, y)}
              onMove={(nx, ny) => {
                if (!ground || !patio) return;
                const [px, py] = settleSpot(
                  ground,
                  patio,
                  [
                    ground.field.x + nx * ground.field.width,
                    ground.field.y + ny * ground.field.height,
                  ],
                  spots.filter((_, other) => other !== i),
                );
                change({ moved: { ...moved, [i]: [share(px, 0), share(py, 1)] } });
              }}
            >
              <span data-tap={bed ? undefined : ""}>
                {bed?.name ?? "Tap"}
                {bed && <small>{bed.need} L/min</small>}
              </span>
            </Point>
          );
        })}
      </div>
      <div className="forage-map" data-ground>
        <RadioGroup
          label="Garden"
          visuallyHidden
          value={garden}
          onValueChange={(next) => change({ garden: next as Garden, moved: {} })}
          className="forage-gardens"
        >
          {Object.keys(GARDENS).map((name) => (
            <RadioGroup.Item key={name} value={name}>
              {name}
            </RadioGroup.Item>
          ))}
        </RadioGroup>
        <Switch
          label="Don’t dig up the patio"
          checked={keep}
          onCheckedChange={(next) => change({ keep: next })}
          size="lg"
        />
        <p className="forage-scale">
          <i style={{ width: bar * pixelsPerMetre }} /> {bar} m
        </p>
      </div>
      <div className="forage-act" data-ground>
        {ready ? (
          <Table density="dense">
            <Table.Caption>To buy</Table.Caption>
            <Table.Body>
              {ready.runs.map(({ size, metres: length }) => (
                <Table.Row key={size}>
                  <Table.RowHeader>
                    <i data-size={size} />
                    {size} mm pipe
                  </Table.RowHeader>
                  <Table.Cell align="end">{Math.ceil(length * SPARE)} m</Table.Cell>
                </Table.Row>
              ))}
              <Table.Row>
                <Table.RowHeader>T-joints</Table.RowHeader>
                <Table.Cell align="end">{ready.joints}</Table.Cell>
              </Table.Row>
            </Table.Body>
          </Table>
        ) : (
          <p className="forage-word">{committed ? "Choosing pipes" : "Looking everywhere"}</p>
        )}
        <p aria-live="polite">
          {ready
            ? ready.turns.length === 1
              ? "Your tap can water every bed at once."
              : `Water in ${ready.turns.length} turns: ${ready.turns.map((turn) => list.format(turn.map((bed) => BEDS[bed].name.toLowerCase()))).join("; then ")}.`
            : "Drag the tap or a bed to move it."}
        </p>
        <Button size="lg" onClick={() => change("commit")}>
          Plan the pipes
        </Button>
      </div>
    </section>
  );
}
