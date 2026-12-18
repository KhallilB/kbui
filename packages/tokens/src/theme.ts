export type OklchColor = {
  readonly l: number;
  readonly c: number;
  readonly h: number;
};

export type SrgbColor = {
  readonly r: number;
  readonly g: number;
  readonly b: number;
};

export type ThemeSchemeInput = {
  readonly id: string;
  readonly label?: string | undefined;
  readonly leadHue: number;
  readonly strength?: number | undefined;
  readonly depth?: number | undefined;
  readonly allowDangerHue?: boolean | undefined;
};

export type ThemeModeColors = {
  readonly accent: OklchColor;
  readonly accentHover: OklchColor;
  readonly accentFg: OklchColor;
  readonly ring: OklchColor;
  readonly resinCore: OklchColor;
};

export type ThemeScheme = {
  readonly id: string;
  readonly label: string;
  readonly leadHue: number;
  readonly strength: number;
  readonly depth: number;
  readonly film: OklchColor;
  readonly body: OklchColor;
  readonly deep: OklchColor;
  readonly light: ThemeModeColors;
  readonly dark: ThemeModeColors;
  readonly lightVars: Readonly<Record<string, string>>;
  readonly darkVars: Readonly<Record<string, string>>;
  toCss(selector?: string): string;
};

const MIN_CONTRAST = 4.5;
const GAMUT_SEARCH_STEPS = 32;
const DEFAULT_STRENGTH = 1;
const DEFAULT_DEPTH = 0.46;

function normalizeHue(hue: number): number {
  return ((hue % 360) + 360) % 360;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function linearToSrgbChannel(u: number): number {
  const sign = u < 0 ? -1 : 1;
  const abs = Math.abs(u);
  return sign * (abs <= 0.0031308 ? 12.92 * abs : 1.055 * abs ** (1 / 2.4) - 0.055);
}

function inSrgbGamut(rgb: SrgbColor): boolean {
  return rgb.r >= 0 && rgb.r <= 1 && rgb.g >= 0 && rgb.g <= 1 && rgb.b >= 0 && rgb.b <= 1;
}

function trimFixed(value: number, digits: number): string {
  const fixed = value.toFixed(digits);
  return fixed.includes(".") ? fixed.replace(/\.?0+$/, "") : fixed;
}

/** Converts an OKLCH color to linear sRGB channels without clamping. */
export function oklchToLinearSrgb(color: OklchColor): SrgbColor {
  const hRad = (normalizeHue(color.h) * Math.PI) / 180;
  const a = color.c * Math.cos(hRad);
  const b = color.c * Math.sin(hRad);

  const l_ = color.l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = color.l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = color.l - 0.0894841775 * a - 1.291485548 * b;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  return {
    r: 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    g: -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    b: -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  };
}

/** Converts an OKLCH color to companded sRGB channels without clamping. */
export function oklchToSrgb(color: OklchColor): SrgbColor {
  const lin = oklchToLinearSrgb(color);
  return {
    r: linearToSrgbChannel(lin.r),
    g: linearToSrgbChannel(lin.g),
    b: linearToSrgbChannel(lin.b),
  };
}

/** Formats an OKLCH color as a CSS `oklch(...)` string. */
export function formatOklch(color: OklchColor): string {
  return `oklch(${trimFixed(color.l, 4)} ${trimFixed(color.c, 4)} ${trimFixed(normalizeHue(color.h), 2)})`;
}

/** Formats a gamut-clamped OKLCH color as a 6-digit hex string. */
export function oklchToHex(color: OklchColor): string {
  const srgb = oklchToSrgb(clampOklchToSrgb(color, 1));
  const channel = (u: number) =>
    Math.round(clamp(u, 0, 1) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(srgb.r)}${channel(srgb.g)}${channel(srgb.b)}`;
}

/** Returns true when normalized hue falls in kbui's reserved danger range [350, 360) ∪ [0, 40]. */
export function isForbiddenLeadHue(hue: number): boolean {
  if (!Number.isFinite(hue)) return false;
  const h = normalizeHue(hue);
  return h >= 350 || h <= 40;
}

/** Binary-searches chroma down to `safetyRatio` of the sRGB gamut boundary at fixed l and h. */
export function clampOklchToSrgb(color: OklchColor, safetyRatio = 0.96): OklchColor {
  const l = clamp(color.l, 0, 1);
  const h = normalizeHue(color.h);
  const c = Math.max(0, color.c);
  const ratio = clamp(safetyRatio, 0, 1);

  if (l <= 0 || l >= 1 || c === 0 || ratio === 0) return { l, c: 0, h };
  if (inSrgbGamut(oklchToLinearSrgb({ l, c: c / ratio, h }))) return { l, c, h };

  let lo = 0;
  let hi = c / ratio;
  for (let i = 0; i < GAMUT_SEARCH_STEPS; i += 1) {
    const mid = (lo + hi) * 0.5;
    if (inSrgbGamut(oklchToLinearSrgb({ l, c: mid, h }))) lo = mid;
    else hi = mid;
  }
  return { l, c: Math.min(c, lo * ratio), h };
}

/** Computes WCAG 2.1 relative luminance for an OKLCH color. */
export function relativeLuminance(color: OklchColor): number {
  const lin = oklchToLinearSrgb(color);
  return 0.2126 * clamp(lin.r, 0, 1) + 0.7152 * clamp(lin.g, 0, 1) + 0.0722 * clamp(lin.b, 0, 1);
}

/** Computes WCAG 2.1 contrast ratio between two OKLCH colors. */
export function contrastRatio(a: OklchColor, b: OklchColor): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

function solveModeColors(params: {
  base: OklchColor;
  hoverDelta: number;
  hoverChromaScale: number;
  strength: number;
  h: number;
  minL: number;
  maxL: number;
  modeName: "light" | "dark";
}): ThemeModeColors {
  const { base, hoverDelta, hoverChromaScale, strength, h, minL, maxL, modeName } = params;
  const makePair = (l: number) => {
    const accent = clampOklchToSrgb({ l, c: base.c, h });
    const hoverL = clamp(l + hoverDelta, minL, maxL);
    const accentHover = clampOklchToSrgb({ l: hoverL, c: base.c * hoverChromaScale, h });
    return { accent, accentHover };
  };

  const fgChromaScale = Math.min(strength, 1);
  const lightTintedFg = clampOklchToSrgb({ l: 0.985, c: 0.006 * fgChromaScale, h });
  const darkTintedFg = clampOklchToSrgb({ l: 0.16, c: 0.015 * fgChromaScale, h });
  const pureWhite: OklchColor = { l: 1, c: 0, h };
  const pureBlack: OklchColor = { l: 0, c: 0, h };

  const initial = makePair(base.l);
  const minContrast = (fg: OklchColor, pair: { accent: OklchColor; accentHover: OklchColor }) =>
    Math.min(contrastRatio(fg, pair.accent), contrastRatio(fg, pair.accentHover));

  const lightScore = minContrast(lightTintedFg, initial);
  const darkScore = minContrast(darkTintedFg, initial);
  const useLightFg = lightScore >= darkScore;

  let fg = useLightFg ? lightTintedFg : darkTintedFg;
  let pair = initial;

  if (minContrast(fg, pair) < MIN_CONTRAST) {
    const extremeFg = useLightFg ? pureWhite : pureBlack;
    if (minContrast(extremeFg, pair) >= MIN_CONTRAST) {
      fg = extremeFg;
    } else {
      // Shift surface lightness away from the chosen foreground until both states clear 4.5:1.
      fg = extremeFg;
      const step = useLightFg ? -0.01 : 0.01;
      let candidateL = base.l;
      while (minContrast(fg, pair) < MIN_CONTRAST) {
        const nextL = clamp(candidateL + step, minL, maxL);
        if (nextL === candidateL) break;
        candidateL = nextL;
        pair = makePair(candidateL);
      }
    }
  }

  const achieved = minContrast(fg, pair);
  if (achieved < MIN_CONTRAST) {
    throw new Error(
      `Unable to satisfy >= ${MIN_CONTRAST}:1 WCAG contrast for ${modeName} mode (achieved ${achieved.toFixed(2)}:1)`,
    );
  }

  const ring = clampOklchToSrgb({
    l: modeName === "light" ? clamp(pair.accent.l - 0.03, minL, maxL) : pair.accent.l,
    c: pair.accent.c,
    h,
  });

  return {
    accent: pair.accent,
    accentHover: pair.accentHover,
    accentFg: fg,
    ring,
    resinCore: pair.accent,
  };
}

function buildVars(mode: ThemeModeColors): Readonly<Record<string, string>> {
  const accent = formatOklch(mode.accent);
  const accentHover = formatOklch(mode.accentHover);
  const accentFg = formatOklch(mode.accentFg);
  return Object.freeze({
    "--kb-color-accent": accent,
    "--kb-color-accent-hover": accentHover,
    "--kb-color-accent-fg": accentFg,
    "--kb-color-action": accent,
    "--kb-color-action-hover": accentHover,
    "--kb-color-action-fg": accentFg,
    "--kb-color-ring": formatOklch(mode.ring),
    "--_kb-resin-core": formatOklch(mode.resinCore),
  });
}

function formatBlock(selector: string, vars: Readonly<Record<string, string>>, indent: string) {
  const declarations = Object.entries(vars)
    .map(([name, value]) => `${indent}  ${name}: ${value};`)
    .join("\n");
  return `${indent}${selector} {\n${declarations}\n${indent}}`;
}

/** Generates a gamut-clamped, WCAG-verified light and dark accent/resin theme from one lead hue. */
export function createThemeScheme(input: ThemeSchemeInput): ThemeScheme {
  if (!input.id.trim()) {
    throw new Error("ThemeSchemeInput.id must be a non-empty string.");
  }
  if (!Number.isFinite(input.leadHue)) {
    throw new Error(`ThemeSchemeInput.leadHue must be a finite number (got ${input.leadHue}).`);
  }
  const leadHue = normalizeHue(input.leadHue);
  if (isForbiddenLeadHue(leadHue) && !input.allowDangerHue) {
    throw new Error(
      `Lead hue ${leadHue} is inside the forbidden danger range [350, 360) ∪ [0, 40]. Pass allowDangerHue: true to override.`,
    );
  }

  const strength = input.strength ?? DEFAULT_STRENGTH;
  const depth = input.depth ?? DEFAULT_DEPTH;
  if (!Number.isFinite(strength) || strength < 0) {
    throw new Error(
      `ThemeSchemeInput.strength must be a non-negative finite number (got ${strength}).`,
    );
  }
  if (!Number.isFinite(depth) || depth <= 0 || depth >= 1) {
    throw new Error(`ThemeSchemeInput.depth must be between 0 and 1 exclusive (got ${depth}).`);
  }

  const film = clampOklchToSrgb({ l: 0.8, c: 0.115 * strength, h: leadHue });
  const body = clampOklchToSrgb({ l: depth, c: 0.155 * strength, h: leadHue });
  const deep = clampOklchToSrgb({ l: 0.27, c: 0.085 * strength, h: leadHue });

  const light = solveModeColors({
    base: body,
    hoverDelta: -0.05,
    hoverChromaScale: 1.04,
    strength,
    h: leadHue,
    minL: 0.16,
    maxL: 0.9,
    modeName: "light",
  });

  const dark = solveModeColors({
    base: film,
    hoverDelta: 0.06,
    hoverChromaScale: 0.92,
    strength,
    h: leadHue,
    minL: 0.2,
    maxL: 0.92,
    modeName: "dark",
  });

  const lightVars = buildVars(light);
  const darkVars = buildVars(dark);

  return {
    id: input.id,
    label: input.label ?? input.id,
    leadHue,
    strength,
    depth,
    film,
    body,
    deep,
    light,
    dark,
    lightVars,
    darkVars,
    toCss(selector = ":root"): string {
      const targets = selector
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
      const effectiveTargets = targets.length > 0 ? targets : [":root"];
      const lightSelector = effectiveTargets.join(", ");
      const darkSelectors = effectiveTargets
        .flatMap((target) =>
          target === ":root"
            ? [
                ':root[data-kb-theme="dark"]',
                ':root[data-theme="dark"]',
                '[data-kb-theme="dark"]',
                '[data-theme="dark"]',
              ]
            : [
                `${target}[data-kb-theme="dark"]`,
                `${target}[data-theme="dark"]`,
                `[data-kb-theme="dark"] ${target}`,
                `[data-theme="dark"] ${target}`,
              ],
        )
        .join(",\n  ");
      const mediaSelector = effectiveTargets
        .map((target) =>
          target === ":root"
            ? ':root:not([data-kb-theme="light"]):not([data-theme="light"])'
            : `:root:not([data-kb-theme="light"]):not([data-theme="light"]) ${target}`,
        )
        .join(",\n    ");

      return [
        "@layer kbui.overrides {",
        formatBlock(lightSelector, lightVars, "  "),
        "",
        formatBlock(darkSelectors, darkVars, "  "),
        "",
        "  @media (prefers-color-scheme: dark) {",
        formatBlock(mediaSelector, darkVars, "    "),
        "  }",
        "}",
        "",
      ].join("\n");
    },
  };
}
