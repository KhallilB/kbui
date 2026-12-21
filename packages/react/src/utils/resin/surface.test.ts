import { afterEach, describe, expect, test, vi } from "vitest";
import { usesCssRenderer } from "./compositor";
import { fragmentSource } from "./shaders";
import { createSurface } from "./surface";

afterEach(() => vi.restoreAllMocks());

function makeStyle(values: Record<string, string>) {
  return {
    borderTopLeftRadius: values.borderTopLeftRadius ?? "8px",
    colorScheme: values.colorScheme ?? "light",
    getPropertyValue: (name: string) => values[name] ?? "",
  } as unknown as CSSStyleDeclaration;
}

describe("resin surface core color resolution", () => {
  test("resolves hex and rgb --_kb-resin-core tokens into normalized RGB", () => {
    const el = document.createElement("button");
    const surface = createSurface(el, { material: "raised" }, vi.fn());

    expect(surface.measure(makeStyle({ "--_kb-resin-core": "#ed5a24" }))).toBe(true);
    const [r, g, b] = surface.paint().core;
    expect(r).toBeCloseTo(237 / 255, 3);
    expect(g).toBeCloseTo(90 / 255, 3);
    expect(b).toBeCloseTo(36 / 255, 3);

    expect(surface.measure(makeStyle({ "--_kb-resin-core": "rgb(30, 34, 41)" }))).toBe(true);
    const [r2, g2, b2] = surface.paint().core;
    expect(r2).toBeCloseTo(30 / 255, 3);
    expect(g2).toBeCloseTo(34 / 255, 3);
    expect(b2).toBeCloseTo(41 / 255, 3);
  });

  test("resolves modern CSS color functions like color-mix() via 2d canvas probe", () => {
    const el = document.createElement("button");
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      getImageData: () => ({ data: new Uint8ClampedArray([163, 52, 68, 255]) }),
      fillStyle: "",
    } as unknown as CanvasRenderingContext2D);

    const surface = createSurface(el, { material: "raised" }, vi.fn());
    const ok = surface.measure(
      makeStyle({ "--_kb-resin-core": "color-mix(in srgb, #a33444 85%, #000)" }),
    );
    expect(ok).toBe(true);
    const [r, g, b] = surface.paint().core;
    expect(r).toBeCloseTo(163 / 255, 3);
    expect(g).toBeCloseTo(52 / 255, 3);
    expect(b).toBeCloseTo(68 / 255, 3);
  });

  test("returns false when --_kb-resin-core is set but unresolvable", () => {
    const el = document.createElement("button");
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);

    const surface = createSurface(el, { material: "raised" }, vi.fn());
    expect(surface.measure(makeStyle({ "--_kb-resin-core": "not-a-color" }))).toBe(false);
  });
});

describe("resin shader optical craft contracts", () => {
  test("raised shader includes studio key ribbon, concentric core radius, crystal pillars, magnetic proximity, hover lift, shoulder, wave shimmer, and light-surface contour", () => {
    const src = fragmentSource("raised");
    expect(src).toContain("smoothTanh");
    expect(src).toContain("keyRibbon");
    expect(src).toContain("coreRadius");
    expect(src).toContain("coreMask");
    expect(src).toContain("cornerPillar");
    expect(src).toContain("u_prox");
    expect(src).toContain("rimEnergy");
    expect(src).toContain("rimGlowDir");
    expect(src).toContain("tiltLift");
    expect(src).toContain("hoverLift");
    expect(src).toContain("r3D");
    expect(src).toContain("shoulderRim");
    expect(src).toContain("waveShimmer");
    expect(src).toContain("isLight");
  });

  test("proximity spring advances smoothly and resets when disabled", () => {
    const el = document.createElement("button");
    const surface = createSurface(el, { material: "raised" }, vi.fn());
    expect(surface.proximity(0.75)).toBe(true);
    expect(surface.proximity(0.75)).toBe(false);
    surface.step(0.12, true);
    expect(surface.paint().prox).toBeGreaterThan(0.1);
    surface.configure({ material: "raised", disabled: true });
    surface.step(1.0, true);
    expect(surface.paint().prox).toBe(0);
  });

  test("hovering off-center tilts the label smoothly and settles flat on leave", () => {
    const el = document.createElement("button");
    let lastTransform: string | undefined;
    const surface = createSurface(el, { material: "raised" }, (t) => {
      lastTransform = t;
    });
    surface.setMode("webgl");
    surface.pointer([0.9, 0.15], true, false);
    surface.step(0.15, true);
    expect(lastTransform).toContain("perspective(480px) rotateX(");
    expect(lastTransform).toContain("rotateY(");

    surface.pointer([0.5, 0.5], false, false);
    for (let i = 0; i < 60; i++) surface.step(0.05, true);
    expect(lastTransform).not.toContain("rotateX(");
  });

  test("flush shader keeps its milled pocket inside the footprint with recessed press occlusion", () => {
    const src = fragmentSource("flush");
    expect(src).toContain("cavity");
    expect(src).toContain("insetShadow");
    expect(src).not.toContain("dDesk - 0.8");
  });

  test("ghost shader condenses around the pointer with a perimeter meniscus", () => {
    const src = fragmentSource("ghost");
    expect(src).toContain("condense");
    expect(src).toContain("meniscus");
  });

  test("flush lift scales with subtle and expressive data-kb-depth presets", () => {
    const style = {
      getPropertyValue: () => "",
      borderTopLeftRadius: "8px",
      colorScheme: "light",
    } as unknown as CSSStyleDeclaration;

    const measureHoverLift = (depth: "subtle" | "standard" | "expressive") => {
      const wrap = document.createElement("div");
      wrap.setAttribute("data-kb-depth", depth);
      const el = document.createElement("button");
      wrap.append(el);
      const surface = createSurface(el, { material: "flush" }, vi.fn());
      surface.measure(style);
      surface.setMode("webgl");
      surface.pointer([0.5, 0.5], true, false);
      for (let i = 0; i < 60; i++) surface.step(0.05, true);
      return surface.paint().lift;
    };

    const subtle = measureHoverLift("subtle");
    const standard = measureHoverLift("standard");
    const expressive = measureHoverLift("expressive");
    expect(subtle).toBeLessThan(standard - 0.15);
    expect(expressive).toBeGreaterThan(standard + 0.3);
  });

  test("reads dark theme from data-kb-theme as well as data-theme", () => {
    const wrap = document.createElement("div");
    wrap.setAttribute("data-kb-theme", "dark");
    const el = document.createElement("button");
    wrap.append(el);
    const surface = createSurface(el, { material: "raised" }, vi.fn());
    surface.measure({
      getPropertyValue: () => "",
      borderTopLeftRadius: "8px",
      colorScheme: "light",
    } as unknown as CSSStyleDeclaration);
    expect(surface.paint().dark).toBe(1);
  });
});

test("renderer scopes include the document root and ignore unknown values", () => {
  const doc = document.implementation.createHTMLDocument();
  doc.documentElement.dataset.kbRenderer = "css";
  doc.body.dataset.kbRenderer = "unknown";
  const button = doc.body.appendChild(doc.createElement("button"));
  expect(usesCssRenderer(button)).toBe(true);
  button.dataset.kbRenderer = "auto";
  expect(usesCssRenderer(button)).toBe(false);
});
