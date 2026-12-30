import { describe, expect, test } from "vitest";
import { rubberBand } from "../../utils/motion/gesture";
import { projectSwipe, resolveSwipe, swipeOffset } from "./useToastSwipe";

describe("toast swipe physics", () => {
  test("projects release velocity forward with momentum deceleration", () => {
    expect(projectSwipe(0, 0)).toBe(0);
    expect(projectSwipe(40, 1000)).toBeCloseTo(40 + 499, 0);
    expect(projectSwipe(-40, -1000)).toBeCloseTo(-539, 0);
  });

  test("commits a slow drag only past half the width", () => {
    const both = ["left", "right"] as const;
    expect(resolveSwipe(160, 0, 320, both)).toBeNull();
    expect(resolveSwipe(-160, 0, 320, both)).toBeNull();
    expect(resolveSwipe(161, 0, 320, both)).toBe("right");
    expect(resolveSwipe(-161, 0, 320, both)).toBe("left");
  });

  test("commits a short fast flick through velocity projection", () => {
    expect(resolveSwipe(30, 900, 320, ["right"])).toBe("right");
    expect(resolveSwipe(30, 60, 320, ["right"])).toBeNull();
  });

  test("cancels when the release reverses the drag or targets a disallowed side", () => {
    expect(resolveSwipe(200, -900, 320, ["left", "right"])).toBeNull();
    expect(resolveSwipe(-200, 0, 320, ["right"])).toBeNull();
  });

  test("tracks allowed directions one-to-one and rubber-bands the others", () => {
    expect(swipeOffset(80, 320, ["right"])).toBe(80);
    expect(swipeOffset(-80, 320, ["right"])).toBeCloseTo(rubberBand(-80, 320));
    expect(Math.abs(swipeOffset(-80, 320, ["right"]))).toBeLessThan(80);
    expect(swipeOffset(-80, 320, ["left", "right"])).toBe(-80);
  });
});
