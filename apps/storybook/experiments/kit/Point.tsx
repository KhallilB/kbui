import { type CSSProperties, type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { clamp } from "./math";

export interface PointProps {
  /** Accessible name of the thing being placed. */
  label: string;
  /** Position inside the nearest positioned parent, 0 to 1. */
  x: number;
  y: number;
  onMove: (x: number, y: number) => void;
  /** Keeps the point on allowed ground; runs before every move. */
  constrain?: (x: number, y: number) => readonly [number, number];
  /** Arrow-key travel; Shift moves four times as far. */
  step?: number;
  /** Spoken position; name a place, not two decimals. */
  valueText: string;
  className?: string;
  children?: ReactNode;
}

/** A thing you place in two dimensions, by hand or with the arrow keys. */
export function Point({
  label,
  x,
  y,
  onMove,
  constrain = (nextX, nextY) => [clamp(nextX), clamp(nextY)],
  step = 0.02,
  valueText,
  className,
  children,
}: PointProps) {
  const grip = useRef<{ dx: number; dy: number; box: DOMRect } | null>(null);
  const [held, setHeld] = useState(false);
  const place = (nextX: number, nextY: number) => onMove(...constrain(nextX, nextY));

  function key(event: KeyboardEvent) {
    const travel = event.shiftKey ? step * 4 : step;
    const by: Record<string, [number, number]> = {
      ArrowLeft: [-travel, 0],
      ArrowRight: [travel, 0],
      ArrowUp: [0, -travel],
      ArrowDown: [0, travel],
    };
    const move = by[event.key];
    if (!move) return;
    event.preventDefault();
    place(x + move[0], y + move[1]);
  }

  return (
    <div
      className={["x-point", className].filter(Boolean).join(" ")}
      style={{ "--x": x, "--y": y } as CSSProperties}
      data-held={held ? "" : undefined}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-roledescription="movable point"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(x * 100)}
      aria-valuetext={valueText}
      onKeyDown={key}
      onPointerDown={(event) => {
        const parent = event.currentTarget.offsetParent;
        if (!parent) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const box = parent.getBoundingClientRect();
        grip.current = {
          dx: x - (event.clientX - box.left) / box.width,
          dy: y - (event.clientY - box.top) / box.height,
          box,
        };
        setHeld(true);
      }}
      onPointerMove={(event) => {
        const held = grip.current;
        if (!held) return;
        place(
          (event.clientX - held.box.left) / held.box.width + held.dx,
          (event.clientY - held.box.top) / held.box.height + held.dy,
        );
      }}
      onLostPointerCapture={() => {
        grip.current = null;
        setHeld(false);
      }}
    >
      {children}
    </div>
  );
}
