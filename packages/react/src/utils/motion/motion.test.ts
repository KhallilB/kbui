import { expect, test } from "vitest";
import { hitTest, rubberBand, startGesture, trailingSlope } from "./gesture";
import { advanceSprings, createSpring, LIFT_EXHALE, LIFT_PRESS, setSpringTuning } from "./spring";

test("substeps a delayed frame and goes to sleep once settled", () => {
  const spring = createSpring(0, LIFT_PRESS);
  spring.target = 1;
  advanceSprings([spring], 0.5, false);
  expect(spring.x).toBeCloseTo(1, 4);
  setSpringTuning(spring, LIFT_EXHALE);
  spring.target = 0;
  expect(advanceSprings([spring], 1.5, false)).toBe(false);
  expect([spring.x, spring.v]).toEqual([0, 0]);
});

test("snap settles without elapsed time", () => {
  const spring = createSpring(0, LIFT_PRESS);
  spring.target = 2;
  expect(advanceSprings([spring], 0, true)).toBe(false);
  expect([spring.x, spring.v]).toEqual([2, 0]);
});

test("rubber band is symmetric, with 0.55 slope at the origin", () => {
  expect(rubberBand(-25, 100)).toBe(-rubberBand(25, 100));
  expect(rubberBand(0.001, 100) / 0.001).toBeCloseTo(0.55);
});

test("estimates velocity using only recent samples in milliseconds", () => {
  expect(
    trailingSlope(
      [
        { t: 0, v: 300 },
        { t: 100, v: 3 },
        { t: 150, v: 8 },
        { t: 200, v: 13 },
      ],
      200,
    ),
  ).toBeCloseTo(100);
  expect(
    trailingSlope(
      [
        { t: 100, v: 1 },
        { t: 100, v: 2 },
      ],
      100,
    ),
  ).toBe(0);
});

test("locks the intended axis and commits a forward flick", () => {
  const spec = { axis: "x", direction: 1, travel: 100, slop: 10 } as const;
  const initial = { x: 0, y: 0, t: 0 };
  expect(startGesture(spec, initial).move({ x: 2, y: 20, t: 10 })).toEqual({ kind: "rejected" });
  const drag = startGesture(spec, initial);
  expect(drag.move({ x: 24, y: 4, t: 30 })).toEqual({ kind: "dragging", progress: 0.24 });
  expect(drag.release(30)).toEqual({ kind: "released", commit: true, velocity: 8 });
});

test("a held pointer can leave and re-enter the forgiving bounds", () => {
  const rect = { left: 0, top: 0, right: 30, bottom: 20 };
  expect(hitTest(rect, 45, 10)).toBe(false);
  expect(hitTest(rect, 32, 10)).toBe(true);
});
