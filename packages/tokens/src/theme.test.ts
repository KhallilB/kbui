import { describe, expect, test } from "bun:test";
import {
  clampOklchToSrgb,
  contrastRatio,
  createThemeScheme,
  isForbiddenLeadHue,
  type OklchColor,
  oklchToLinearSrgb,
  oklchToSrgb,
} from "./theme";

const SHOWCASE_HUES = [62, 155, 202, 262, 284, 306, 342] as const;

const FORBIDDEN_NEUTRAL_VARS = [
  "--kb-color-bg",
  "--kb-color-surface",
  "--kb-color-fg",
  "--kb-color-muted",
  "--kb-color-border",
  "--kb-color-text",
  "--kb-color-text-primary",
  "--kb-color-text-muted",
];

function expectInSrgbGamut(color: OklchColor, label: string) {
  const lin = oklchToLinearSrgb(color);
  const srgb = oklchToSrgb(color);
  for (const [name, value] of Object.entries(lin)) {
    expect(value, `${label} linear.${name}`).toBeGreaterThanOrEqual(0);
    expect(value, `${label} linear.${name}`).toBeLessThanOrEqual(1);
  }
  for (const [name, value] of Object.entries(srgb)) {
    expect(value, `${label} srgb.${name}`).toBeGreaterThanOrEqual(0);
    expect(value, `${label} srgb.${name}`).toBeLessThanOrEqual(1);
  }
}

describe("isForbiddenLeadHue", () => {
  test("flags normalized hues in [350, 360) and [0, 40] as reserved danger hues", () => {
    for (const hue of [0, 15, 40, 350, 355, 359.9, 360, -5, -10, 375]) {
      expect(isForbiddenLeadHue(hue), `hue ${hue}`).toBe(true);
    }
  });

  test("accepts hues in (40, 350)", () => {
    for (const hue of [40.1, 41, ...SHOWCASE_HUES, 349, 349.9, -11]) {
      expect(isForbiddenLeadHue(hue), `hue ${hue}`).toBe(false);
    }
  });
});

describe("clampOklchToSrgb", () => {
  test("clamps out-of-gamut chroma to safetyRatio of the sRGB boundary at fixed l and h", () => {
    const raw: OklchColor = { l: 0.72, c: 0.35, h: 155 };
    const clamped = clampOklchToSrgb(raw);
    expect(clamped.l).toBe(raw.l);
    expect(clamped.h).toBe(raw.h);
    expect(clamped.c).toBeLessThan(raw.c);
    expect(clamped.c).toBeGreaterThan(0);
    expectInSrgbGamut(clamped, "clamped");

    // Stepping slightly above 1 / 0.96 of the clamped chroma must leave the sRGB gamut.
    const justOutside = oklchToLinearSrgb({
      l: clamped.l,
      c: (clamped.c / 0.96) * 1.01,
      h: clamped.h,
    });
    const outOfGamut =
      justOutside.r < 0 ||
      justOutside.r > 1 ||
      justOutside.g < 0 ||
      justOutside.g > 1 ||
      justOutside.b < 0 ||
      justOutside.b > 1;
    expect(outOfGamut).toBe(true);
  });

  test("preserves colors already well inside the sRGB gamut", () => {
    const subtle: OklchColor = { l: 0.5, c: 0.02, h: 262 };
    expect(clampOklchToSrgb(subtle)).toEqual(subtle);
  });

  test("clamps near-boundary in-gamut chroma to safetyRatio of the gamut boundary without undershooting", () => {
    const clampedFromOutside = clampOklchToSrgb({ l: 0.72, c: 0.35, h: 155 }, 0.96);
    const maxBoundary = clampedFromOutside.c / 0.96;
    const nearBoundary = clampOklchToSrgb({ l: 0.72, c: maxBoundary * 0.98, h: 155 }, 0.96);
    expect(nearBoundary.c).toBeCloseTo(clampedFromOutside.c, 6);
    expect(clampOklchToSrgb(clampedFromOutside, 0.96).c).toBeCloseTo(clampedFromOutside.c, 6);
  });
});

describe("contrastRatio", () => {
  test("matches WCAG 2.1 reference values for black, white, and identical colors", () => {
    const black: OklchColor = { l: 0, c: 0, h: 0 };
    const white: OklchColor = { l: 1, c: 0, h: 0 };
    expect(contrastRatio(white, black)).toBeCloseTo(21, 5);
    expect(contrastRatio(black, white)).toBeCloseTo(21, 5);
    expect(contrastRatio(white, white)).toBeCloseTo(1, 5);
  });
});

describe("createThemeScheme", () => {
  test("rejects forbidden danger hues unless allowDangerHue is true", () => {
    for (const leadHue of [0, 15, 355, 359.9]) {
      expect(() => createThemeScheme({ id: `danger-${leadHue}`, leadHue })).toThrow(
        /forbidden|danger/i,
      );
    }

    const allowed = createThemeScheme({
      id: "override-red",
      leadHue: 15,
      allowDangerHue: true,
    });
    expect(allowed.id).toBe("override-red");
    expect(allowed.leadHue).toBe(15);
  });

  test("builds gamut-safe, >= 4.5:1 contrast schemes across showcase hues, full 41..349 range, and low-chroma smoke", () => {
    const cases = [
      ...SHOWCASE_HUES.map((leadHue) => ({ id: `hue-${leadHue}`, leadHue })),
      { id: "smoke", leadHue: 262, strength: 0.12 },
      { id: "edge-low", leadHue: 41 },
      { id: "edge-high", leadHue: 349 },
      { id: "mid-depth-deadzone", leadHue: 202, depth: 0.58 },
      { id: "bright-depth", leadHue: 62, depth: 0.72 },
    ];

    for (const input of cases) {
      const scheme = createThemeScheme(input);

      for (const [name, color] of [
        ["film", scheme.film],
        ["body", scheme.body],
        ["deep", scheme.deep],
        ["light.accent", scheme.light.accent],
        ["light.accentHover", scheme.light.accentHover],
        ["light.accentFg", scheme.light.accentFg],
        ["light.ring", scheme.light.ring],
        ["light.resinCore", scheme.light.resinCore],
        ["dark.accent", scheme.dark.accent],
        ["dark.accentHover", scheme.dark.accentHover],
        ["dark.accentFg", scheme.dark.accentFg],
        ["dark.ring", scheme.dark.ring],
        ["dark.resinCore", scheme.dark.resinCore],
      ] as const) {
        expectInSrgbGamut(color, `${input.id}.${name}`);
      }

      expect(
        contrastRatio(scheme.light.accentFg, scheme.light.accent),
        `${input.id} light accent`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(scheme.light.accentFg, scheme.light.accentHover),
        `${input.id} light accentHover`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(scheme.dark.accentFg, scheme.dark.accent),
        `${input.id} dark accent`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(scheme.dark.accentFg, scheme.dark.accentHover),
        `${input.id} dark accentHover`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("accepts every integer hue in 41..349 without sRGB clipping or contrast failure", () => {
    for (let leadHue = 41; leadHue <= 349; leadHue += 1) {
      const scheme = createThemeScheme({ id: `h-${leadHue}`, leadHue });
      expectInSrgbGamut(scheme.light.accent, `h-${leadHue}.light.accent`);
      expectInSrgbGamut(scheme.dark.accent, `h-${leadHue}.dark.accent`);
      expect(contrastRatio(scheme.light.accentFg, scheme.light.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(scheme.dark.accentFg, scheme.dark.accent)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("emits required accent and resin CSS vars without touching neutral stone/bg/text tokens", () => {
    const scheme = createThemeScheme({ id: "cobalt", label: "Cobalt", leadHue: 262 });
    const required = [
      "--kb-color-accent",
      "--kb-color-accent-hover",
      "--kb-color-accent-fg",
      "--kb-color-ring",
      "--_kb-resin-core",
    ];

    for (const vars of [scheme.lightVars, scheme.darkVars]) {
      for (const key of required) {
        expect(vars[key], key).toBeDefined();
        expect(vars[key]?.length).toBeGreaterThan(0);
      }
      for (const neutral of FORBIDDEN_NEUTRAL_VARS) {
        expect(vars[neutral], `must not emit ${neutral}`).toBeUndefined();
      }
      for (const key of Object.keys(vars)) {
        expect(key).not.toMatch(/^--kb-color-(bg|surface|fg|muted|border|text)/);
      }
    }
  });

  test('toCss emits @layer kbui.overrides with light and [data-kb-theme="dark"] blocks', () => {
    const scheme = createThemeScheme({ id: "cobalt", leadHue: 262 });
    const rootCss = scheme.toCss();
    expect(rootCss).toContain("@layer kbui.overrides");
    expect(rootCss).toContain(":root {");
    expect(rootCss).toContain('[data-kb-theme="dark"]');
    expect(rootCss).toContain(`--kb-color-accent: ${scheme.lightVars["--kb-color-accent"]};`);
    expect(rootCss).toContain(`--kb-color-accent: ${scheme.darkVars["--kb-color-accent"]};`);
    expect(rootCss).not.toContain("--kb-color-bg");
    expect(rootCss).not.toContain("--kb-color-surface");

    const scopedCss = scheme.toCss(".workspace-accent");
    expect(scopedCss).toContain(".workspace-accent {");
    expect(scopedCss).toContain('.workspace-accent[data-kb-theme="dark"]');

    const multiCss = scheme.toCss(".card, .panel");
    expect(multiCss).toContain(".card, .panel {");
    expect(multiCss).toContain('.card[data-kb-theme="dark"]');
    expect(multiCss).toContain('.panel[data-kb-theme="dark"]');
    expect(multiCss).toContain('[data-kb-theme="dark"] .card');
    expect(multiCss).toContain('[data-kb-theme="dark"] .panel');
    expect(multiCss).not.toContain('.card, .panel[data-kb-theme="dark"]');
    expect(multiCss).not.toContain('[data-kb-theme="dark"] .card, .panel');
  });
});
