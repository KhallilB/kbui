import { act, fireEvent, render, renderHook } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import tokenFile from "../../../tokens/tokens.json";
import { SPRINGS, type SpringState, stepSpring, usePointerLight, useSpringValue } from "./index";

const tokens = tokenFile as unknown as {
  motion: Record<"easing" | "duration", Record<string, { $value: string }>>;
};

const rest: SpringState = { value: 0, velocity: 0, settled: true };

describe("spring presets", () => {
  test("every CSS spring has a duration and a JavaScript preset", () => {
    const springs = (group: "easing" | "duration") =>
      Object.keys(tokens.motion[group])
        .filter((name) => name.startsWith("spring-"))
        .sort();
    const presets = Object.values(SPRINGS)
      .map((config) => config.token)
      .sort();
    expect(springs("duration")).toEqual(springs("easing"));
    expect(presets).toEqual(springs("easing"));
  });

  test.each(Object.entries(SPRINGS))("%s follows its CSS linear() curve", (_, config) => {
    const curve = tokens.motion.easing[config.token]?.$value ?? "";
    const stops = curve.slice(7, -1).split(",").map(Number);
    expect(tokens.motion.duration[config.token]?.$value).toBe(`${config.durationMs}ms`);
    expect(stops.length).toBeGreaterThan(2);
    const interval = config.durationMs / 1000 / (stops.length - 1);
    let state = rest;
    const sampled = stops.map((_, i) => {
      if (i > 0) state = stepSpring(state, 1, config, interval);
      return state.value;
    });
    const error = Math.max(...sampled.map((value, i) => Math.abs(value - (stops[i] ?? 0))));
    expect(error).toBeLessThanOrEqual(0.003);
  });

  test("frequency is the reciprocal of response", () => {
    for (const config of Object.values(SPRINGS)) {
      expect(config.frequency).toBeCloseTo(1 / config.response, 10);
    }
  });
});

describe("stepSpring", () => {
  test("is frame-rate independent", () => {
    const once = stepSpring(rest, 1, SPRINGS.press, 0.05);
    let split = rest;
    for (let i = 0; i < 5; i++) split = stepSpring(split, 1, SPRINGS.press, 0.01);
    expect(split.value).toBeCloseTo(once.value, 9);
    expect(split.velocity).toBeCloseTo(once.velocity, 9);
  });

  test("clamps a stalled frame to 100ms and ignores negative or invalid time", () => {
    expect(stepSpring(rest, 1, SPRINGS.engage, 5)).toEqual(
      stepSpring(rest, 1, SPRINGS.engage, 0.1),
    );
    for (const dt of [-1, Number.NaN]) {
      expect(stepSpring(rest, 1, SPRINGS.engage, dt)).toEqual({
        value: 0,
        velocity: 0,
        settled: false,
      });
    }
  });

  test("never mutates its input and settles exactly on the target", () => {
    const start = Object.freeze({ ...rest });
    let state: SpringState = start;
    for (let i = 0; i < 40; i++) {
      state = stepSpring(state, 1, SPRINGS.exhale, 0.1);
      if (state.settled) break;
    }
    expect(start).toEqual(rest);
    expect(state).toEqual({ value: 1, velocity: 0, settled: true });
  });

  test("snaps under reduced motion", () => {
    const moving = { value: 0.4, velocity: 3, settled: false };
    expect(stepSpring(moving, 1, SPRINGS.snap, 0.016, true)).toEqual({
      value: 1,
      velocity: 0,
      settled: true,
    });
  });

  test("raises undamped tunings so the spring still settles", () => {
    let state = rest;
    for (let i = 0; i < 600; i++) {
      state = stepSpring(state, 1, { response: 0.3, damping: 0 }, 0.1);
      if (state.settled) break;
    }
    expect(state).toEqual({ value: 1, velocity: 0, settled: true });
  });

  test("handles critically damped and overdamped tunings", () => {
    for (const damping of [1, 1.6]) {
      let state = rest;
      for (let i = 0; i < 120; i++) {
        const previous = state.value;
        state = stepSpring(state, 1, { response: 0.3, damping }, 1 / 60);
        expect(state.value).toBeGreaterThanOrEqual(previous);
        expect(state.value).toBeLessThanOrEqual(1);
        if (i === 0) {
          expect(state.value).toBeGreaterThan(0);
          expect(state.value).toBeLessThan(1);
        }
        if (state.settled) break;
      }
      expect(state).toEqual({ value: 1, velocity: 0, settled: true });
    }
  });
});

function mockMotionPreference(reduce: boolean) {
  const listeners = new Set<() => void>();
  const query = (media: string) => ({
    matches: reduce && media.includes("reduced-motion"),
    media,
    addEventListener: vi.fn((_: string, listener: () => void) => listeners.add(listener)),
    removeEventListener: vi.fn((_: string, listener: () => void) => listeners.delete(listener)),
  });
  vi.stubGlobal("matchMedia", vi.fn(query));
  return listeners;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  mockMotionPreference(false);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useSpringValue", () => {
  test("starts at its target without scheduling a frame", () => {
    const { result } = renderHook(() => useSpringValue(4, "press"));
    expect(result.current).toBe(4);
    expect(vi.getTimerCount()).toBe(0);
  });

  test("keeps momentum when retargeted mid-flight, then sleeps", () => {
    const { result, rerender } = renderHook(({ target }) => useSpringValue(target, "engage"), {
      initialProps: { target: 0 },
    });
    rerender({ target: 1 });
    act(() => vi.advanceTimersByTime(80));
    const before = result.current;
    expect(before).toBeGreaterThan(0);
    expect(before).toBeLessThan(1);

    rerender({ target: 0 });
    act(() => vi.advanceTimersByTime(16));
    const restart = stepSpring(
      { value: before, velocity: 0, settled: false },
      0,
      SPRINGS.engage,
      0.016,
    );
    expect(result.current).toBeGreaterThan(restart.value + 0.05);

    act(() => vi.advanceTimersByTime(3000));
    expect(result.current).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  test("accepts a custom tuning", () => {
    const { result, rerender } = renderHook(
      ({ target }) => useSpringValue(target, { response: 0.1, damping: 1 }),
      { initialProps: { target: 0 } },
    );
    rerender({ target: 1 });
    act(() => vi.advanceTimersByTime(2000));
    expect(result.current).toBe(1);
  });

  test("snaps without frames under prefers-reduced-motion", () => {
    mockMotionPreference(true);
    const { result, rerender } = renderHook(({ target }) => useSpringValue(target), {
      initialProps: { target: 0 },
    });
    rerender({ target: 10 });
    expect(result.current).toBe(10);
    expect(vi.getTimerCount()).toBe(0);
  });
});

function Light({ disabled }: { disabled?: boolean | undefined }) {
  const ref = useRef<HTMLDivElement>(null);
  const light = usePointerLight(ref, { disabled });
  return (
    <div
      ref={ref}
      data-testid="surface"
      data-x={light.x}
      data-y={light.y}
      data-active={light.active}
      {...light.handlers}
    />
  );
}

function renderLight(disabled?: boolean) {
  const view = render(<Light disabled={disabled} />);
  const surface = view.getByTestId("surface");
  surface.getBoundingClientRect = () => new DOMRect(100, 200, 200, 100);
  const read = () => ({
    x: Number(surface.dataset.x),
    y: Number(surface.dataset.y),
    active: surface.dataset.active === "true",
  });
  return { ...view, surface, read };
}

describe("usePointerLight", () => {
  test("tracks the normalized pointer and relaxes to center on leave", () => {
    const { surface, read } = renderLight();
    expect(read()).toEqual({ x: 0.5, y: 0.5, active: false });

    fireEvent.pointerEnter(surface, { clientX: 250, clientY: 225 });
    act(() => vi.advanceTimersByTime(3000));
    expect(read()).toEqual({ x: 0.75, y: 0.25, active: true });

    fireEvent.pointerMove(surface, { clientX: 900, clientY: 0 });
    act(() => vi.advanceTimersByTime(3000));
    expect(read()).toEqual({ x: 1, y: 0, active: true });

    fireEvent.pointerLeave(surface);
    act(() => vi.advanceTimersByTime(3000));
    expect(read()).toEqual({ x: 0.5, y: 0.5, active: false });
    expect(vi.getTimerCount()).toBe(0);
  });

  test("stays centered under prefers-reduced-motion", () => {
    mockMotionPreference(true);
    const { surface, read } = renderLight();
    fireEvent.pointerEnter(surface, { clientX: 250, clientY: 225 });
    expect(read()).toEqual({ x: 0.5, y: 0.5, active: true });
    expect(vi.getTimerCount()).toBe(0);
  });

  test("ignores the pointer while disabled", () => {
    const { surface, read } = renderLight(true);
    fireEvent.pointerEnter(surface, { clientX: 250, clientY: 225 });
    expect(read()).toEqual({ x: 0.5, y: 0.5, active: false });
    expect(vi.getTimerCount()).toBe(0);
  });

  test("cancels its frame and media listeners on unmount", () => {
    const listeners = mockMotionPreference(false);
    const { surface, unmount } = renderLight();
    expect(listeners.size).toBeGreaterThan(0);
    fireEvent.pointerEnter(surface, { clientX: 250, clientY: 225 });
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    expect(listeners.size).toBe(0);
  });
});
