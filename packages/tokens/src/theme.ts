export type OklchColor = { readonly l: number; readonly c: number; readonly h: number };
export type SrgbColor = { readonly r: number; readonly g: number; readonly b: number };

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
  readonly accentInk: OklchColor;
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
// Worst-case neutral surface grounds from tokens.json color.surface (#e9ecf1 light, #1e2229 dark).
const LIGHT_SURFACE_GROUND: OklchColor = { l: 0.941, c: 0.008, h: 262 };
const DARK_SURFACE_GROUND: OklchColor = { l: 0.249, c: 0.014, h: 261 };

const normalizeHue = (hue: number) => ((hue % 360) + 360) % 360;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const inSrgbGamut = ({ r, g, b }: SrgbColor) =>
  r >= 0 && r <= 1 && g >= 0 && g <= 1 && b >= 0 && b <= 1;

function linearToSrgbChannel(u: number): number {
  const abs = Math.abs(u);
  const mag = abs <= 0.0031308 ? 12.92 * abs : 1.055 * abs ** (1 / 2.4) - 0.055;
  return u < 0 ? -mag : mag;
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
  const [l3, m3, s3] = [l_ * l_ * l_, m_ * m_ * m_, s_ * s_ * s_];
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
  const { r, g, b } = oklchToSrgb(clampOklchToSrgb(color, 1));
  const hex = (u: number) =>
    Math.round(clamp(u, 0, 1) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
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
  const { r, g, b } = oklchToLinearSrgb(color);
  return 0.2126 * clamp(r, 0, 1) + 0.7152 * clamp(g, 0, 1) + 0.0722 * clamp(b, 0, 1);
}

/** Computes WCAG 2.1 contrast ratio between two OKLCH colors. */
export function contrastRatio(a: OklchColor, b: OklchColor): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function solveModeColors(
  base: OklchColor,
  hoverDelta: number,
  hoverChromaScale: number,
  strength: number,
  h: number,
  minL: number,
  maxL: number,
  modeName: "light" | "dark",
): ThemeModeColors {
  const makePair = (l: number) => ({
    accent: clampOklchToSrgb({ l, c: base.c, h }),
    accentHover: clampOklchToSrgb({
      l: clamp(l + hoverDelta, minL, maxL),
      c: base.c * hoverChromaScale,
      h,
    }),
  });
  const fgScale = Math.min(strength, 1);
  const lightFg = clampOklchToSrgb({ l: 0.985, c: 0.006 * fgScale, h });
  const darkFg = clampOklchToSrgb({ l: 0.16, c: 0.015 * fgScale, h });
  const minContrast = (fg: OklchColor, p: { accent: OklchColor; accentHover: OklchColor }) =>
    Math.min(contrastRatio(fg, p.accent), contrastRatio(fg, p.accentHover));

  let pair = makePair(base.l);
  const useLightFg = minContrast(lightFg, pair) >= minContrast(darkFg, pair);
  let fg = useLightFg ? lightFg : darkFg;

  if (minContrast(fg, pair) < MIN_CONTRAST) {
    fg = useLightFg ? { l: 1, c: 0, h } : { l: 0, c: 0, h };
    const step = useLightFg ? -0.01 : 0.01;
    let candidateL = base.l;
    while (minContrast(fg, pair) < MIN_CONTRAST) {
      const nextL = clamp(candidateL + step, minL, maxL);
      if (nextL === candidateL) break;
      candidateL = nextL;
      pair = makePair(candidateL);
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
  const ground = modeName === "light" ? LIGHT_SURFACE_GROUND : DARK_SURFACE_GROUND;
  const inkStep = modeName === "light" ? -0.01 : 0.01;
  let inkL = modeName === "light" ? Math.min(pair.accent.l, 0.54) : Math.max(pair.accent.l, 0.72);
  let accentInk = clampOklchToSrgb({ l: inkL, c: pair.accent.c, h });
  while (contrastRatio(accentInk, ground) < MIN_CONTRAST) {
    const nextL = clamp(inkL + inkStep, 0.14, 0.96);
    if (nextL === inkL) break;
    inkL = nextL;
    accentInk = clampOklchToSrgb({ l: inkL, c: pair.accent.c, h });
  }
  return { ...pair, accentFg: fg, accentInk, ring, resinCore: pair.accent };
}

function buildVars(mode: ThemeModeColors): Readonly<Record<string, string>> {
  const [accent, hover, fg, ink] = [
    formatOklch(mode.accent),
    formatOklch(mode.accentHover),
    formatOklch(mode.accentFg),
    formatOklch(mode.accentInk),
  ];
  return Object.freeze({
    "--kb-color-accent": accent,
    "--kb-color-accent-hover": hover,
    "--kb-color-accent-fg": fg,
    "--kb-color-accent-ink": ink,
    "--kb-color-action": accent,
    "--kb-color-action-hover": hover,
    "--kb-color-action-fg": fg,
    "--kb-color-ring": formatOklch(mode.ring),
    "--_kb-resin-core": formatOklch(mode.resinCore),
  });
}

const formatBlock = (sel: string, vars: Readonly<Record<string, string>>, indent: string) =>
  `${indent}${sel} {\n${Object.entries(vars)
    .map(([k, v]) => `${indent}  ${k}: ${v};`)
    .join("\n")}\n${indent}}`;

/** Generates a gamut-clamped, WCAG-verified light and dark accent/resin theme from one lead hue. */
export function createThemeScheme(input: ThemeSchemeInput): ThemeScheme {
  if (!input.id.trim()) throw new Error("ThemeSchemeInput.id must be a non-empty string.");
  if (!Number.isFinite(input.leadHue)) {
    throw new Error(`ThemeSchemeInput.leadHue must be a finite number (got ${input.leadHue}).`);
  }
  const leadHue = normalizeHue(input.leadHue);
  if (isForbiddenLeadHue(leadHue) && !input.allowDangerHue) {
    throw new Error(
      `Lead hue ${leadHue} is inside the forbidden danger range [350, 360) ∪ [0, 40]. Pass allowDangerHue: true to override.`,
    );
  }
  const strength = input.strength ?? 1;
  const depth = input.depth ?? 0.46;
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
  const light = solveModeColors(body, -0.05, 1.04, strength, leadHue, 0.16, 0.9, "light");
  const dark = solveModeColors(film, 0.06, 0.92, strength, leadHue, 0.2, 0.92, "dark");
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
      const parts = selector
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const targets = parts.length > 0 ? parts : [":root"];
      const lightSel = targets
        .flatMap((t) =>
          t === ":root"
            ? [
                ":root",
                ':root[data-kb-theme="light"]',
                ':root[data-theme="light"]',
                '[data-kb-theme="light"]',
                '[data-theme="light"]',
              ]
            : [
                t,
                `${t}[data-kb-theme="light"]`,
                `${t}[data-theme="light"]`,
                `:where([data-kb-theme="light"]) ${t}`,
                `:where([data-theme="light"]) ${t}`,
                `${t} [data-kb-theme="light"]`,
                `${t} [data-theme="light"]`,
              ],
        )
        .join(",\n  ");
      const darkSel = targets
        .flatMap((t) =>
          t === ":root"
            ? [
                ':root[data-kb-theme="dark"]',
                ':root[data-theme="dark"]',
                '[data-kb-theme="dark"]',
                '[data-theme="dark"]',
              ]
            : [
                `${t}[data-kb-theme="dark"]`,
                `${t}[data-theme="dark"]`,
                `:where([data-kb-theme="dark"]) ${t}:where(:not([data-kb-theme="light"]):not([data-theme="light"]))`,
                `:where([data-theme="dark"]) ${t}:where(:not([data-kb-theme="light"]):not([data-theme="light"]))`,
                `${t} [data-kb-theme="dark"]`,
                `${t} [data-theme="dark"]`,
              ],
        )
        .join(",\n  ");
      const mediaSel = targets
        .map((t) =>
          t === ":root"
            ? ':root:not([data-kb-theme="light"]):not([data-theme="light"])'
            : `:where(:root:not([data-kb-theme="light"]):not([data-theme="light"])) ${t}:where(:not([data-kb-theme="light"]):not([data-theme="light"]))`,
        )
        .join(",\n    ");
      return [
        "@layer kbui.overrides {",
        formatBlock(lightSel, lightVars, "  "),
        "",
        formatBlock(darkSel, darkVars, "  "),
        "",
        "  @media (prefers-color-scheme: dark) {",
        formatBlock(mediaSel, darkVars, "    "),
        "  }",
        "}",
        "",
      ].join("\n");
    },
  };
}
