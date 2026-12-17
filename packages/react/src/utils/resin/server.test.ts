// @vitest-environment node

import { createElement, useRef } from "react";
import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { useResinSurface } from "./useResinSurface";

test("imports and renders without a browser", () => {
  function Surface() {
    const ref = useRef<HTMLButtonElement>(null);
    const { activeMode } = useResinSurface(ref, { material: "raised" });
    return createElement(
      "button",
      { ref, type: "button", "data-kb-resin-mode": activeMode },
      "Save",
    );
  }
  expect(renderToString(createElement(Surface))).toContain('data-kb-resin-mode="css"');
});
