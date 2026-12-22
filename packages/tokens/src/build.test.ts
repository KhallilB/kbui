import { describe, expect, test } from "bun:test";
import real from "../tokens.json";
import { buildTokens, type Token, type TokenTree } from "./build";

const tree: TokenTree = {
  blue: { "500": { $type: "color", $value: "#2563eb" } },
  gray: { "950": { $type: "color", $value: "#0a0a0a" } },
  white: { $type: "color", $value: "#ffffff" },
  space: { "4": { $type: "dimension", $value: "1rem" } },
  color: {
    bg: { $type: "color", $value: "{white}", $extensions: { "kb.dark": "{gray.950}" } },
    accent: { $type: "color", $value: "{blue.500}" },
  },
  button: { radius: { $type: "dimension", $value: "0.5rem" } },
};

describe("buildTokens", () => {
  test("emits every token as a --kb var in :root", () => {
    const { css } = buildTokens(tree);
    expect(css).toContain("--kb-blue-500: #2563eb;");
    expect(css).toContain("--kb-white: #ffffff;");
    expect(css).toContain("--kb-space-4: 1rem;");
    expect(css).toContain("--kb-button-radius: 0.5rem;");
  });

  test("resolves aliases to var() references", () => {
    const { css } = buildTokens(tree);
    expect(css).toContain("--kb-color-bg: var(--kb-white);");
    expect(css).toContain("--kb-color-accent: var(--kb-blue-500);");
  });

  test("emits kb.dark values in both dark blocks only", () => {
    const { css } = buildTokens(tree);
    const dark = css.slice(css.indexOf('[data-theme="dark"]) {'), css.indexOf("@media"));
    expect(dark).toContain("--kb-color-bg: var(--kb-gray-950);");
    expect(css).toContain(':root:not([data-theme="light"])');
    expect(css).not.toContain("--kb-color-accent: var(--kb-gray-950)");
  });

  test("theme selectors have zero specificity so later consumer rules win", () => {
    const { css } = buildTokens(tree);
    const selectors = css
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.endsWith("{") && !l.startsWith("@"))
      .map((l) => l.slice(0, -1).trim());
    expect(selectors).toHaveLength(4);
    for (const s of selectors) expect(s).toMatch(/^:where\(.*\)$/);
  });

  test("theme containers redeclare only theme-dependent tokens", () => {
    const themed: TokenTree = {
      ...tree,
      panel: {
        background: { $type: "color", $value: "{color.bg}" },
        radius: { $type: "dimension", $value: "{button.radius}" },
      },
    };
    const { css } = buildTokens(themed);
    const root = css.slice(0, css.indexOf("}"));
    expect(root).toContain("--kb-space-4: 1rem;");
    expect(root).toContain("--kb-panel-radius: var(--kb-button-radius);");
    for (const sel of ['[data-theme="light"])', '[data-theme="dark"])']) {
      const start = css.indexOf(`${sel} {`);
      const body = css.slice(start, css.indexOf("}", start));
      expect(body).toContain("--kb-color-bg:");
      expect(body).toContain("--kb-panel-background: var(--kb-color-bg);");
      expect(body).not.toContain("--kb-space-4");
      expect(body).not.toContain("--kb-panel-radius");
      expect(body).not.toContain("--kb-color-accent");
    }
  });

  test("each theme block declares its color-scheme for light-dark()", () => {
    const { css } = buildTokens(tree);
    const blocks = css.split(/\n(?=\S)/).filter((b) => b.includes("{"));
    expect(blocks.map((b) => b.match(/color-scheme: (\w+);/)?.[1])).toEqual([
      "light",
      "light",
      "dark",
      "dark",
    ]);
  });

  test("emits a typed nested object of var names", () => {
    const { ts } = buildTokens(tree);
    expect(ts).toContain("export const tokens = {");
    expect(ts).toContain('"bg": "--kb-color-bg"');
    expect(ts).toContain("} as const;");
  });

  test("throws on unknown alias", () => {
    expect(() => buildTokens({ a: { $type: "color", $value: "{nope}" } })).toThrow(/nope/);
  });

  test("throws when two paths map to the same var", () => {
    const dup: TokenTree = {
      a: {
        b: { c: { $type: "color", $value: "#111" } },
        "b-c": { $type: "color", $value: "#222" },
      },
    };
    expect(() => buildTokens(dup)).toThrow("Duplicate token var --kb-a-b-c");
  });

  test("throws on invalid key", () => {
    expect(() => buildTokens({ "bad key": { $type: "color", $value: "#111" } })).toThrow(
      'Invalid token key "bad key"',
    );
  });

  test("throws when $value is not a string", () => {
    const bad = { a: { $type: "number", $value: 4 } } as unknown as TokenTree;
    expect(() => buildTokens(bad)).toThrow(/\$value/);
  });

  test("throws on unsupported $type or incompatible alias target", () => {
    expect(() => buildTokens({ a: { $type: "bogus", $value: "1px" } })).toThrow(
      /Unsupported token \$type/,
    );
    expect(() =>
      buildTokens({
        size: { $type: "dimension", $value: "1rem" },
        tint: { $type: "color", $value: "{size}" },
      }),
    ).toThrow(/Incompatible token alias/);
  });

  test("ignores $-prefixed group metadata", () => {
    const grouped = {
      g: { $description: "notes", x: { $type: "color", $value: "#111" } },
    } as unknown as TokenTree;
    const { css } = buildTokens(grouped);
    expect(css).toContain("--kb-g-x: #111;");
    expect(css).not.toContain("description");
  });

  test("emits readonly js and dts", () => {
    const { js, dts } = buildTokens(tree);
    expect(js).toContain("export const tokens = {");
    expect(js).not.toContain("as const");
    expect(dts.startsWith("export declare const tokens:")).toBe(true);
    expect(dts).toContain('readonly "bg": "--kb-color-bg";');
  });

  test("omits dark blocks when no token has kb.dark", () => {
    const { css } = buildTokens({ a: { $type: "color", $value: "#111" } });
    expect(css).not.toContain('[data-theme="dark"]');
    expect(css).not.toContain("@media");
  });

  test("emits kb.forced values last, for root and theme containers, under forced colors", () => {
    const forced: TokenTree = {
      ...tree,
      mark: {
        $type: "color",
        $value: "{blue.500}",
        $extensions: { "kb.dark": "{white}", "kb.forced": "Highlight" },
      },
    };
    const { css } = buildTokens(forced);
    const start = css.indexOf("@media (forced-colors: active) {");
    expect(start).toBeGreaterThan(css.indexOf("@media (prefers-color-scheme: dark)"));
    const block = css.slice(start);
    expect(block).toContain(":where(:root, [data-theme]) {");
    expect(block).toContain("--kb-mark: Highlight;");
    expect(block).not.toContain("--kb-color-bg");
  });

  test("omits the forced-colors block when no token has kb.forced", () => {
    expect(buildTokens(tree).css).not.toContain("forced-colors");
  });

  test("snapshot of css output", () => {
    expect(buildTokens(tree).css).toMatchSnapshot();
  });
});

describe("tokens.json", () => {
  const { css } = buildTokens(real as TokenTree);
  type Node = { [key: string]: Node } & Token;
  const node = (path: string) =>
    path.split(".").reduce((n, k) => n[k] as Node, real as unknown as Node);
  // Resolve aliases within chosen theme.
  const hex = (path: string, theme: "light" | "dark"): string => {
    const t = node(path);
    const value = theme === "dark" ? (t.$extensions?.["kb.dark"] ?? t.$value) : t.$value;
    const alias = value.match(/^\{(.+)\}$/);
    return alias ? hex(alias[1] as string, theme) : value;
  };
  const luminance = (h: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = Number.parseInt(h.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
    return (hi + 0.05) / (lo + 0.05);
  };

  // CSS Color 4 matrices, so the check matches what browsers paint for color-mix(in oklab).
  const mixOklab = (tint: string, base: string, percent: number) => {
    const apply = (rows: number[][], v: number[]) =>
      rows.map((row) => row.reduce((sum, factor, i) => sum + factor * (v[i] ?? 0), 0));
    const toLab = (h: string) => {
      const linear = [1, 3, 5].map((i) => {
        const c = Number.parseInt(h.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      const lms = apply(
        [
          [0.4122214708, 0.5363325363, 0.0514459929],
          [0.2119034982, 0.6806995451, 0.1073969566],
          [0.0883024619, 0.2817188376, 0.6299787005],
        ],
        linear,
      ).map(Math.cbrt);
      return apply(
        [
          [0.2104542553, 0.793617785, -0.0040720468],
          [1.9779984951, -2.428592205, 0.4505937099],
          [0.0259040371, 0.7827717662, -0.808675766],
        ],
        lms,
      );
    };
    const [a, b] = [toLab(tint), toLab(base)];
    const lms = apply(
      [
        [1, 0.3963377774, 0.2158037573],
        [1, -0.1055613458, -0.0638541728],
        [1, -0.0894841775, -1.291485548],
      ],
      a.map((v, i) => (v * percent + (b[i] ?? 0) * (100 - percent)) / 100),
    ).map((v) => v ** 3);
    const channels = apply(
      [
        [4.0767416621, -3.3077115913, 0.2309699292],
        [-1.2684380046, 2.6097574011, -0.3413193965],
        [-0.0041960863, -0.7034186147, 1.707614701],
      ],
      lms,
    ).map((v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
    return `#${channels
      .map((c) =>
        Math.round(Math.min(1, Math.max(0, c)) * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;
  };

  test.each(["recessed", "flat", "flush", "raised", "floating"])(
    "%s has readable colors and an explicit forced-colors mapping",
    (level) => {
      const surface = `surface.${level}`;
      const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
      for (const [part, systemColor] of [
        ["bg", "Canvas"],
        ["fg", "CanvasText"],
        ["border", "CanvasText"],
      ] as const) {
        expect(node(`${surface}.${part}`).$extensions?.["kb.dark"]).toBeDefined();
        expect(forced).toContain(`--kb-surface-${level}-${part}: ${systemColor};`);
      }
      for (const theme of ["light", "dark"] as const) {
        expect(
          contrast(hex(`${surface}.fg`, theme), hex(`${surface}.bg`, theme)),
        ).toBeGreaterThanOrEqual(4.5);
      }
      expect(forced).toContain(`--kb-surface-${level}-shadow: none;`);
    },
  );

  test("attention text stays readable on backgrounds and action fills", () => {
    for (const theme of ["light", "dark"] as const) {
      for (const ground of ["color.bg", "color.surface", "material.surface-bg"]) {
        expect(
          contrast(hex("color.attention-ink", theme), hex(ground, theme)),
        ).toBeGreaterThanOrEqual(4.5);
      }
      for (const fill of ["color.attention", "color.attention-hover"]) {
        expect(contrast(hex("color.attention-fg", theme), hex(fill, theme))).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    }
  });

  test("attention fills and text use paired system colors", () => {
    const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
    expect(forced).toContain("--kb-color-attention: Highlight;");
    expect(forced).toContain("--kb-color-attention-hover: Highlight;");
    expect(forced).toContain("--kb-color-attention-fg: HighlightText;");
    expect(forced).toContain("--kb-color-attention-ink: CanvasText;");
  });

  test("ghost hover preserves text and border contrast", () => {
    for (const theme of ["light", "dark"] as const) {
      const background = hex("surface.ghost.bg-hover", theme);
      const border = hex("surface.ghost.border-hover", theme);
      expect(contrast(hex("color.fg", theme), background)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(border, background)).toBeGreaterThanOrEqual(3);
      expect(contrast(border, hex("color.bg", theme))).toBeGreaterThanOrEqual(3);
    }
    expect(node("surface.ghost.bg-hover").$extensions?.["kb.forced"]).toBe("Canvas");
    expect(node("surface.ghost.border-hover").$extensions?.["kb.forced"]).toBe("CanvasText");
  });

  describe("visualization roles", () => {
    const roles = ["current", "visited", "changed", "error", "discarded", "frontier", "path"];

    test("marks read as text on the page and surface in both themes", () => {
      for (const theme of ["light", "dark"] as const) {
        for (const role of roles) {
          for (const ground of ["color.bg", "color.surface"]) {
            expect(contrast(hex(`viz.${role}`, theme), hex(ground, theme))).toBeGreaterThanOrEqual(
              4.5,
            );
          }
        }
      }
    });

    test("tint text reads on its tint and marks stand out from it in both themes", () => {
      for (const theme of ["light", "dark"] as const) {
        for (const role of roles) {
          const tint = hex(`viz.${role}-bg`, theme);
          expect(contrast(hex(`viz.${role}-fg`, theme), tint)).toBeGreaterThanOrEqual(4.5);
          expect(contrast(hex(`viz.${role}`, theme), tint)).toBeGreaterThanOrEqual(3);
        }
      }
    });

    test("keeps current apart from the accent so a cursor never reads as an error", () => {
      expect(hex("viz.current", "light")).not.toBe(hex("color.accent", "light"));
      expect(hex("viz.current", "dark")).not.toBe(hex("color.accent", "dark"));
    });

    test("maps every role to system colors under forced colors", () => {
      const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
      for (const role of roles) {
        for (const part of ["", "-bg", "-fg"]) {
          expect(forced).toMatch(new RegExp(`--kb-viz-${role}${part}: [A-Za-z]+;`));
        }
      }
      expect(forced).toContain("--kb-viz-current: Highlight;");
      expect(forced).toContain("--kb-viz-changed-bg: Mark;");
      expect(forced).toContain("--kb-viz-discarded: GrayText;");
    });
  });

  test.each(["link.color", "link.hover"])("%s reads as inline text in both themes", (path) => {
    for (const theme of ["light", "dark"] as const) {
      for (const ground of ["color.bg", "color.surface"]) {
        expect(contrast(hex(path, theme), hex(ground, theme))).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test("filled actions share readable resting and hover pairs across themes", () => {
    expect(node("color.action")).toBeDefined();
    for (const theme of ["light", "dark"] as const) {
      const overlay = hex("material.action-sheen", theme)
        .match(/[\d.]+/g)
        ?.map(Number);
      if (overlay?.length !== 4) throw new Error("Expected rgba action sheen");
      const [red, green, blue, alpha] = overlay as [number, number, number, number];
      for (const [bg, hover, fg] of [
        ["color.action", "color.action-hover", "color.action-fg"],
        ["button.danger-bg", "button.danger-hover-bg", "button.danger-fg"],
      ] as const) {
        const foreground = hex(fg, theme);
        for (const path of [bg, hover]) {
          const background = hex(path, theme);
          expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
          const sheen = `#${[red, green, blue]
            .map((channel, index) =>
              Math.round(
                Number.parseInt(background.slice(index * 2 + 1, index * 2 + 3), 16) * (1 - alpha) +
                  channel * alpha,
              )
                .toString(16)
                .padStart(2, "0"),
            )
            .join("")}`;
          expect(contrast(foreground, sheen)).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(hex("radiogroup.primary-background", theme)).toBe(hex("color.action", theme));
      expect(hex("radiogroup.primary-color", theme)).toBe(hex("color.action-fg", theme));
    }
    expect(hex("color.action-fg", "dark")).toBe("#ffffff");
  });

  test("primary segmented selection uses readable theme-specific fill and text", () => {
    for (const theme of ["light", "dark"] as const) {
      expect(
        contrast(
          hex("radiogroup.primary-color", theme),
          hex("radiogroup.primary-background", theme),
        ),
      ).toBeGreaterThanOrEqual(4.5);
    }
    expect(hex("radiogroup.primary-background", "light")).toBe(hex("color.accent", "light"));
    expect(hex("radiogroup.primary-color", "light")).toBe(hex("color.accent-fg", "light"));
    expect(hex("radiogroup.primary-color", "dark")).toBe("#ffffff");
    expect(hex("radiogroup.primary-background", "dark")).not.toBe(hex("color.accent", "dark"));
  });

  test("snapshot of the shipped css", () => {
    expect(css).toMatchSnapshot();
  });

  describe("code block and syntax highlighting tokens", () => {
    const syntaxRoles = [
      "keyword",
      "string",
      "comment",
      "number",
      "tag",
      "attribute",
      "type",
      "function",
      "operator",
      "property",
    ] as const;

    test("syntax tokens maintain WCAG AA 4.5:1 contrast across page, surface, and field backgrounds in both themes", () => {
      for (const theme of ["light", "dark"] as const) {
        for (const role of syntaxRoles) {
          for (const ground of ["color.bg", "color.surface", "material.field-bg"]) {
            expect(
              contrast(hex(`code.syntax.${role}`, theme), hex(ground, theme)),
              `${role} on ${ground} (${theme})`,
            ).toBeGreaterThanOrEqual(4.5);
          }
        }
      }
    });

    test("diff rows keep syntax and edge marks readable in both themes", () => {
      for (const [kind, source] of [
        ["added", "color.success"],
        ["removed", "color.danger"],
      ] as const) {
        const background = node(`code.diff.${kind}.background`);
        expect(node(`code.diff.${kind}.border`).$value).toBe(`{${source}}`);
        for (const theme of ["light", "dark"] as const) {
          const value = theme === "dark" ? background.$extensions?.["kb.dark"] : background.$value;
          const [, tint, percent, base] =
            /^color-mix\(in oklab, \{(.+)\} (\d+)%, \{(.+)\}\)$/.exec(String(value)) ?? [];
          expect(tint).toBe(source);
          const ground = mixOklab(hex(source, theme), hex(String(base), theme), Number(percent));
          for (const role of [...syntaxRoles.map((name) => `code.syntax.${name}`), "color.fg"]) {
            expect(
              contrast(hex(role, theme), ground),
              `${role} on ${kind} (${theme})`,
            ).toBeGreaterThanOrEqual(4.5);
          }
          expect(contrast(hex(source, theme), ground)).toBeGreaterThanOrEqual(3);
        }
      }
    });

    test("diff rows drop their tint and keep edge marks under forced colors", () => {
      const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
      for (const kind of ["added", "removed"]) {
        expect(forced).toContain(`--kb-code-diff-${kind}-background: Canvas;`);
        expect(forced).toContain(`--kb-code-diff-${kind}-border: CanvasText;`);
      }
    });

    test("maps syntax tokens to system colors under forced colors", () => {
      const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
      for (const role of syntaxRoles) {
        expect(forced).toMatch(new RegExp(`--kb-code-syntax-${role}: (?:CanvasText|GrayText);`));
      }
    });
  });

  describe("callout tone tokens", () => {
    const tones = ["neutral", "info", "success", "warning", "danger"] as const;

    test("callout tone tokens derive from semantic scheme colors and preserve contrast in both themes", () => {
      const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
      for (const tone of tones) {
        expect(node(`callout.accent.${tone}`).$value).toMatch(/^\{color\./);
        expect(node(`callout.ink.${tone}`).$value).toMatch(/^\{color\./);
        expect(forced).toContain(`--kb-callout-bg-${tone}: Canvas;`);
        expect(forced).toContain(`--kb-callout-ink-${tone}: CanvasText;`);
        for (const theme of ["light", "dark"] as const) {
          expect(
            contrast(hex(`callout.ink.${tone}`, theme), hex("material.surface-bg", theme)),
            `callout.ink.${tone} on material.surface-bg (${theme})`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    });
  });

  test("proposed state surfaces and code line highlights derive from semantic tokens", () => {
    expect(node("code.line-highlight-background").$value).toContain("{color.accent}");
    expect(node("code.line-highlight-background").$extensions?.["kb.dark"]).toContain(
      "{color.accent}",
    );
    expect(node("surface.state.proposed.bg").$value).toContain("{color.info}");
    expect(node("surface.state.proposed.bg").$extensions?.["kb.dark"]).toContain("{color.info}");
  });
});

test("explicit light containers restore light theme values inside dark roots", () => {
  const css = buildTokens(tree).css;
  const start = css.indexOf(':where([data-theme="light"]) {');
  expect(css.slice(start, css.indexOf("}", start))).toContain("--kb-color-bg: var(--kb-white);");
});

test("dark scopes rebind aliases against their own semantic values", () => {
  const css = buildTokens(real as TokenTree).css;
  const darkBlock = css.slice(css.indexOf(':where([data-theme="dark"]) {'), css.indexOf("@media"));
  expect(darkBlock).toContain("--kb-card-background: var(--kb-material-surface-bg);");
  expect(darkBlock).toContain("--kb-material-raised-face: linear-gradient(");
});
