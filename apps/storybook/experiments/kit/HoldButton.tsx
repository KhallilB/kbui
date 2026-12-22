import { Button } from "@kb.ui/react";
import { type HTMLAttributes, type RefObject, useEffect, useRef, useState } from "react";
import { advanceHold } from "./hold";

export interface HoldOptions {
  /** How long to hold, in seconds. Give harder decisions more. */
  seconds: number;
  onHeld: () => void;
  /** Share held so far, 0 to 1, for drawing the same progress somewhere else. */
  progress?: RefObject<number> | undefined;
}

const isPress = (key: string) => key === " " || key === "Enter";

/** Press and hold for anything: a button, a picture of the thing, or both at once. */
export function useHold({ seconds, onHeld, progress }: HoldOptions) {
  const own = useRef(0);
  const share = progress ?? own;
  const [holding, setHolding] = useState(false);
  const [asking, setAsking] = useState(false);
  /** The button being pressed; the click that follows its release is not a new answer. */
  const pressed = useRef<EventTarget | null>(null);
  const letGo = useRef(0);
  const latest = useRef(onHeld);
  latest.current = onHeld;
  const paint = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let request = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const next = advanceHold(share.current, holding, (now - last) / 1000, seconds);
      last = now;
      share.current = next;
      paint.current?.style.setProperty("--held", String(next));
      if (next >= 1 && holding) {
        setHolding(false);
        latest.current();
      } else if (holding || next > 0) request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [holding, seconds, share]);

  const start = (by: EventTarget | null = null) => {
    clearTimeout(letGo.current);
    pressed.current = by;
    setAsking(false);
    setHolding(true);
  };
  const stop = () => {
    setHolding(false);
    letGo.current = window.setTimeout(() => {
      pressed.current = null;
    }, 300);
  };
  const pointer: HTMLAttributes<HTMLElement> = {
    onPointerDown: (event) => {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      start();
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onLostPointerCapture: stop,
    onContextMenu: (event) => event.preventDefault(),
  };
  const button: HTMLAttributes<HTMLElement> = {
    ...pointer,
    onPointerDown: (event) => {
      pointer.onPointerDown?.(event);
      if (event.button === 0) pressed.current = event.currentTarget;
    },
    onKeyDown: (event) => {
      if (!isPress(event.key)) return;
      event.preventDefault();
      if (!event.repeat) start(event.currentTarget);
    },
    onKeyUp: (event) => isPress(event.key) && stop(),
    onBlur: () => {
      stop();
      setAsking(false);
    },
    // Screen readers and voice control click without a press, so they confirm with a second click.
    onClick: (event) => {
      if (pressed.current === event.currentTarget) pressed.current = null;
      else if (asking) {
        setAsking(false);
        latest.current();
      } else setAsking(true);
    },
  };
  return { holding, asking, pointer, button, paint };
}

export interface HoldButtonProps extends HoldOptions {
  className?: string;
  /** What it does; the hold is announced for you. */
  children: string;
  /** Shares one hold with another surface; pass the result of `useHold`. */
  hold?: ReturnType<typeof useHold>;
}

/** A button for decisions you should not make by accident. Style `--held` (0 to 1) as you like. */
export function HoldButton({
  seconds,
  onHeld,
  progress,
  hold,
  children,
  className,
}: HoldButtonProps) {
  const own = useHold({ seconds, onHeld, progress });
  const { asking, button, holding, paint } = hold ?? own;
  return (
    <Button
      {...button}
      className={className ?? ""}
      ref={paint}
      data-holding={holding ? "" : undefined}
      aria-label={asking ? `Press again to ${children.toLowerCase()}` : undefined}
    >
      {asking ? "Press again to confirm" : `Hold to ${children.toLowerCase()}`}
    </Button>
  );
}
