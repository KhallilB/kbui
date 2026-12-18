// @vitest-environment node
import { useRef } from "react";
import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { usePointerLight, usePrefersReducedMotion, useSpringValue } from "./index";

function Surface() {
  const ref = useRef<HTMLDivElement>(null);
  const light = usePointerLight(ref);
  const lift = useSpringValue(2, "press");
  const reduced = usePrefersReducedMotion();
  return (
    <div
      ref={ref}
      data-light={`${light.x},${light.y},${light.active}`}
      data-lift={lift}
      data-reduced={reduced}
    />
  );
}

test("renders on the server without a window", () => {
  expect(globalThis.window).toBeUndefined();
  expect(renderToString(<Surface />)).toBe(
    '<div data-light="0.5,0.5,false" data-lift="2" data-reduced="false"></div>',
  );
});
