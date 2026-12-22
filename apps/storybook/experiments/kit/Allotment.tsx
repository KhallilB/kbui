import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { apportion, type Part, settle } from "./apportion";
import { clamp } from "./math";

export interface AllotmentPart extends Part {
  /** Accessible name. */
  readonly label: string;
}

export interface Cell {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly share: number;
  readonly held: boolean;
}

export interface AllotmentProps {
  /** Accessible name of the whole thing being shared out. */
  label: string;
  parts: readonly AllotmentPart[];
  /** Rows of part ids, top to bottom. Parts in one row sit side by side. */
  rows: readonly (readonly string[])[];
  shares: Readonly<Record<string, number>>;
  onSharesChange: (shares: Record<string, number>) => void;
  step: number;
  formatShare: (share: number) => string;
  /** Shares as drawn right now, when they are animated toward the real ones. */
  drawn?: Readonly<Record<string, number>>;
  onHoldChange?: (held: boolean) => void;
  children: (cell: Cell) => ReactNode;
  className?: string;
}

type Edge = "top" | "bottom" | "left" | "right";

/**
 * Shares one fixed total between parts, drawn as areas. Growing one part squeezes the others,
 * softest first, so the total can never be wrong. Every part is also a slider.
 */
export function Allotment({
  label,
  parts,
  rows,
  shares,
  onSharesChange,
  step,
  formatShare,
  drawn = shares,
  onHoldChange,
  children,
  className,
}: AllotmentProps) {
  const root = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [held, setHeld] = useState<{ id: string; edge: Edge } | null>(null);
  const grab = useRef<{
    from: Readonly<Record<string, number>>;
    offset: number;
    box: DOMRect;
  } | null>(null);
  const live = useRef<Record<string, number> | null>(null);

  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    const measure = () => setBox({ width: element.clientWidth, height: element.clientHeight });
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    measure();
    return () => watch.disconnect();
  }, []);

  const total = Object.values(drawn).reduce((sum, share) => sum + share, 0);
  const layout = (
    of: Readonly<Record<string, number>>,
    size: { width: number; height: number },
  ) => {
    const places = new Map<string, { x: number; y: number; width: number; height: number }>();
    let y = 0;
    for (const row of rows) {
      const sum = row.reduce((all, id) => all + of[id], 0);
      const height = (sum / total) * size.height;
      let x = 0;
      for (const id of row) {
        const width = (of[id] / sum) * size.width;
        places.set(id, { x, y, width, height });
        x += width;
      }
      y += height;
    }
    return places;
  };
  const places = layout(drawn, box);
  const most = (part: AllotmentPart) =>
    Math.round(total) -
    parts.reduce(
      (sum, other) => sum + (other.id === part.id ? 0 : other.give ? other.min : shares[other.id]),
      0,
    );

  const edgeAt = (id: string, edge: Edge, of: Readonly<Record<string, number>>, size: DOMRect) => {
    const place = layout(of, size).get(id);
    if (!place) return 0;
    if (edge === "left") return place.x;
    if (edge === "right") return place.x + place.width;
    return edge === "top" ? place.y : place.y + place.height;
  };

  function down(event: PointerEvent<HTMLDivElement>, id: string) {
    const element = root.current;
    const place = places.get(id);
    const part = parts.find((candidate) => candidate.id === id);
    if (!element || !place || !part?.give) return;
    const size = element.getBoundingClientRect();
    const x = event.clientX - size.left;
    const y = event.clientY - size.top;
    const row = rows.findIndex((ids) => ids.includes(id));
    const alone = rows[row].length === 1;
    const reach: [Edge, number][] = [];
    // You hold the nearest edge that can move: not an outer one, nor one against a fixed part.
    if (row > 0) reach.push(["top", y - place.y]);
    if (row < rows.length - 1) reach.push(["bottom", place.y + place.height - y]);
    if (!alone && rows[row][0] !== id) reach.push(["left", x - place.x]);
    if (!alone && rows[row].at(-1) !== id) reach.push(["right", place.x + place.width - x]);
    const least = apportion(parts, shares, id, part.min);
    const greatest = apportion(parts, shares, id, total);
    const edge = reach
      .sort((a, b) => a[1] - b[1])
      .find(
        ([to]) => Math.abs(edgeAt(id, to, least, size) - edgeAt(id, to, greatest, size)) > 1,
      )?.[0];
    if (!edge) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const pointer = edge === "left" || edge === "right" ? x : y;
    grab.current = {
      from: { ...shares },
      offset: edgeAt(id, edge, shares, size) - pointer,
      box: size,
    };
    setHeld({ id, edge });
    onHoldChange?.(true);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const hold = grab.current;
    if (!hold || !held) return;
    const { id, edge } = held;
    const across = edge === "left" || edge === "right";
    const goal =
      (across ? event.clientX - hold.box.left : event.clientY - hold.box.top) + hold.offset;
    // Find the share that puts the edge under the finger; the others move too, so solve for it.
    const outward = edge === "bottom" || edge === "right" ? 1 : -1;
    let low = 0;
    let high = total;
    for (let i = 0; i < 22; i++) {
      const middle = (low + high) / 2;
      const at = edgeAt(id, edge, apportion(parts, hold.from, id, middle), hold.box);
      if ((at - goal) * outward < 0) low = middle;
      else high = middle;
    }
    live.current = apportion(parts, hold.from, id, (low + high) / 2);
    onSharesChange(live.current);
  }

  function up() {
    if (!grab.current || !held) return;
    grab.current = null;
    if (live.current) onSharesChange(settle(live.current, step, held.id));
    live.current = null;
    setHeld(null);
    onHoldChange?.(false);
  }

  function key(event: KeyboardEvent, part: AllotmentPart) {
    const share = shares[part.id];
    const wanted: Record<string, number> = {
      ArrowUp: share + step,
      ArrowRight: share + step,
      ArrowDown: share - step,
      ArrowLeft: share - step,
      PageUp: share + step * 4,
      PageDown: share - step * 4,
      Home: part.min,
      End: most(part),
    };
    const next = wanted[event.key];
    if (next === undefined) return;
    event.preventDefault();
    if (!part.give) return;
    onSharesChange(settle(apportion(parts, shares, part.id, next), step, part.id));
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would take part in form layout.
    <div
      ref={root}
      className={["x-allotment", className].filter(Boolean).join(" ")}
      role="group"
      aria-label={label}
    >
      {box.height > 0 &&
        rows.flat().map((id) => {
          const part = parts.find((candidate) => candidate.id === id);
          const place = places.get(id);
          if (!part || !place) return null;
          const isHeld = held?.id === id;
          return (
            <div
              key={id}
              className="x-allotment-part"
              data-part={id}
              data-held={isHeld ? held.edge : undefined}
              data-rigid={part.give === 0 ? "" : undefined}
              style={
                {
                  transform: `translate(${place.x}px, ${place.y}px)`,
                  width: place.width,
                  height: place.height,
                } as CSSProperties
              }
              role="slider"
              tabIndex={0}
              aria-label={part.label}
              aria-readonly={part.give === 0 || undefined}
              aria-valuemin={part.min}
              aria-valuemax={most(part)}
              aria-valuenow={clamp(Math.round(shares[id] / step) * step, part.min, most(part))}
              aria-valuetext={formatShare(Math.round(shares[id] / step) * step)}
              onPointerDown={(event) => down(event, id)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onKeyDown={(event) => key(event, part)}
            >
              {children({
                id,
                width: place.width,
                height: place.height,
                share: shares[id],
                held: isHeld,
              })}
            </div>
          );
        })}
    </div>
  );
}
