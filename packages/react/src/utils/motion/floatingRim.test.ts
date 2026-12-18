import { describe, expect, test, vi } from "vitest";
import { clearFloatingRim, updateFloatingRim } from "./floatingRim";

describe("floatingRim", () => {
  test("tracks mouse coordinates and resets active state on leave", () => {
    const node = document.createElement("div");
    vi.spyOn(node, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 40, y: 20, width: 200, height: 100 }),
    );

    updateFloatingRim({
      pointerType: "mouse",
      clientX: 115,
      clientY: 65,
      currentTarget: node,
    });

    expect(node.style.getPropertyValue("--_kb-rim-x")).toBe("75.0px");
    expect(node.style.getPropertyValue("--_kb-rim-y")).toBe("45.0px");
    expect(node.style.getPropertyValue("--_kb-rim-active")).toBe("1");

    clearFloatingRim({ currentTarget: node });
    expect(node.style.getPropertyValue("--_kb-rim-active")).toBe("0");
  });

  test("ignores touch pointer moves", () => {
    const node = document.createElement("div");
    updateFloatingRim({
      pointerType: "touch",
      clientX: 50,
      clientY: 50,
      currentTarget: node,
    });

    expect(node.style.getPropertyValue("--_kb-rim-active")).toBe("");
  });
});
