import { afterEach, expect, test, vi } from "vitest";
import { registerSurface } from "./compositor";
import { createSurface } from "./surface";

const { draw } = vi.hoisted(() => ({ draw: vi.fn() }));
vi.mock("./renderer", () => ({
  BLEED: 14,
  createRenderer: () => ({ clear: vi.fn(), dispose: vi.fn(), draw }),
}));

afterEach(() => vi.restoreAllMocks());

test.each([false, true])(
  "clips nested overflow and honors containing blocks (absolute=%s)",
  (absolute) => {
    const outer = document.createElement("div");
    const inner = document.createElement("div");
    const button = document.createElement("button");
    document.body.append(outer);
    outer.append(inner);
    inner.append(button);
    outer.style.overflowY = "hidden";
    if (absolute) {
      outer.style.position = "relative";
      button.style.position = "absolute";
      Object.defineProperty(button, "offsetParent", { value: outer });
    }
    inner.style.overflowX = "auto";
    let innerLeft = 36;
    Object.defineProperty(outer, "clientHeight", { value: 56 });
    Object.defineProperty(inner, "clientWidth", { value: 48 });
    vi.spyOn(outer, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 0, y: 50, width: 200, height: 56 }),
    );
    vi.spyOn(inner, "getBoundingClientRect").mockImplementation(() =>
      DOMRect.fromRect({ x: innerLeft, y: 20, width: 48, height: 100 }),
    );
    vi.spyOn(button, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 40, y: 60, width: 80, height: 32 }),
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      clearRect: vi.fn(),
      drawImage: vi.fn(),
      getExtension: () => null,
    } as unknown as CanvasRenderingContext2D);
    const frames = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
    const registration = registerSurface(
      createSurface(button, { material: "raised" }, vi.fn()),
      vi.fn(),
    );

    try {
      frames.mock.lastCall?.[0](16);
      expect(draw).toHaveBeenLastCalledWith(
        expect.objectContaining({ rect: expect.objectContaining({ left: 40, right: 120 }) }),
        expect.any(Number),
        expect.any(Number),
        expect.any(Number),
        { left: absolute ? 0 : 36, top: 50, right: absolute ? window.innerWidth : 84, bottom: 106 },
      );
      innerLeft = 30;
      inner.dispatchEvent(new Event("scroll"));
      frames.mock.lastCall?.[0](32);
      expect(draw.mock.lastCall?.[4]).toEqual({
        left: absolute ? 0 : 30,
        top: 50,
        right: absolute ? window.innerWidth : 78,
        bottom: 106,
      });
    } finally {
      registration?.dispose();
      outer.remove();
    }
  },
);
