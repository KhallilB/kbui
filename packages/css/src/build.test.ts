import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { transform } from "lightningcss";
import tokens from "../../tokens/tokens.json";
import {
  anatomyRoots,
  buildCss,
  paletteRefs,
  paletteRefsIn,
  rawStyleValues,
  rawStyleValuesIn,
} from "./build";

const src = new URL("./", import.meta.url).pathname;
let dist: string;

beforeAll(async () => {
  dist = await mkdtemp(join(tmpdir(), "kbui-css-"));
  await buildCss(src, dist);
});

afterAll(async () => {
  await rm(dist, { recursive: true, force: true });
});

function mediaRules(css: string, name: string, value: string) {
  return transform({
    filename: "component.css",
    code: Buffer.from(css),
    visitor: {
      StyleSheet(sheet) {
        return {
          ...sheet,
          rules: sheet.rules.filter(
            (rule) =>
              rule.type === "media" &&
              rule.value.query.mediaQueries.some(
                ({ condition }) =>
                  condition?.type === "feature" &&
                  condition.value.type === "plain" &&
                  condition.value.name === name &&
                  condition.value.value.type === "ident" &&
                  condition.value.value.value === value,
              ),
          ),
        };
      },
    },
  }).code.toString();
}
const forcedColors = (css: string) => mediaRules(css, "forced-colors", "active");
const reducedMotion = (css: string) => mediaRules(css, "prefers-reduced-motion", "reduce");

async function fixture(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "kbui-fixture-"));
  await mkdir(join(root, "components"), { recursive: true });
  await writeFile(join(root, "reset.css"), "");
  for (const [name, body] of Object.entries(files)) {
    await writeFile(join(root, "components", name), body);
  }
  return root;
}

describe("buildCss", () => {
  test("attention maps status and callout to their own tone tokens", async () => {
    for (const component of ["status", "callout"]) {
      const css = await readFile(join(src, "components", `${component}.css`), "utf8");
      const rule = css.split(`.kb-${component}[data-tone="attention"] {`)[1]?.split("}")[0];
      if (component === "status") {
        expect(rule).toContain("--_status-ink: var(--kb-status-attention)");
      } else {
        for (const part of ["accent", "ink", "bg"]) {
          expect(rule).toContain(`--_callout-${part}: var(--kb-callout-${part}-attention)`);
        }
      }
    }
  });

  test("bundles tokens, reset and every component into styles.css", async () => {
    const css = await readFile(join(dist, "styles.css"), "utf8");
    expect(css).toContain("--kb-color-bg:");
    expect(css).toContain(".kb-sr-only");
    for (const root of await anatomyRoots(src)) expect(css).toContain(root);
  });

  test("retains spring easing in the minified consumer bundle", async () => {
    const css = await readFile(join(dist, "styles.css"), "utf8");
    for (const spring of ["engage", "press", "exhale", "snap", "settle"] as const) {
      const name = `spring-${spring}` as const;
      const curve = tokens.motion.easing[name].$value;
      const stops = (linear: string) => linear.slice(7, -1).split(",").map(Number);
      const compiled = css.match(new RegExp(`--kb-motion-easing-${name}:\\s*(linear\\([^)]*\\))`));
      expect(compiled?.[1]).toBeDefined();
      expect(stops(compiled?.[1] ?? "")).toEqual(stops(curve));
    }
  });

  test("switch input preserves vertical pan and pinch zoom", async () => {
    const css = await readFile(join(dist, "components", "switch.css"), "utf8");
    expect(css.match(/\.kb-switch-control\{[^}]+\}/)?.[0]).toContain(
      "touch-action:pan-y pinch-zoom",
    );
  });

  test("puts every kbui rule in a kbui cascade layer", async () => {
    const css = await readFile(join(dist, "styles.css"), "utf8");
    expect(css).toStartWith("@layer kbui.tokens{");
    const unlayered = css.replace(
      /@layer kbui\.\w+\{(?:[^{}]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*\}/g,
      "",
    );
    expect(unlayered).toBe("");
    expect(await readFile(join(dist, "reset.css"), "utf8")).toStartWith("@layer kbui.reset{");
    expect(await readFile(join(dist, "components", "button.css"), "utf8")).toStartWith(
      "@layer kbui.components{",
    );
  });

  test("emits standalone reset and component files", async () => {
    expect(await readdir(dist)).toContain("reset.css");
    expect(await readdir(join(dist, "components"))).toEqual(
      expect.arrayContaining([
        "button.css",
        "input.css",
        "dialog.css",
        "toast.css",
        "table.css",
        "descriptionlist.css",
        "collectionlist.css",
        "collectionrow.css",
        "image.css",
        "avatar.css",
        "thumbnail.css",
        "tabs.css",
        "pageheader.css",
        "statsrow.css",
        "copyabletext.css",
        "codeblock.css",
        "confirmaction.css",
        "supportingpane.css",
      ]),
    );
  });

  test("every component file declares an anatomy root", async () => {
    const roots = await anatomyRoots(src);
    expect(roots).toEqual(expect.arrayContaining([".kb-button", ".kb-input", ".kb-dialog-popup"]));
  });

  test("component css never references a palette primitive", async () => {
    expect(await paletteRefs(src)).toEqual([]);
  });

  test("paletteRefs flags palette vars (fallback, spaced) and raw literals", async () => {
    const root = await fixture({
      "bad.css": `/* Anatomy: .kb-bad */
.kb-bad {
  a: var(--kb-gray-500);
  b: var(--kb-gray-500, red);
  c: var( --kb-blue-600 );
  d: #fff;
}
`,
    });
    const hits = await paletteRefs(root);
    expect(hits).toHaveLength(4);
    for (const m of ["--kb-gray-500", "--kb-blue-600", "#fff"]) {
      expect(hits.some((h) => h.includes(m))).toBe(true);
    }
    await rm(root, { recursive: true, force: true });
  });

  test("paletteRefs flags the amber, green and teal families", async () => {
    const root = await fixture({
      "fam.css": `/* Anatomy: .kb-fam */
.kb-fam {
  a: var(--kb-amber-500);
  b: var(--kb-green-400);
  c: var(--kb-teal-600);
}
`,
    });
    const hits = await paletteRefs(root);
    expect(hits).toHaveLength(3);
    for (const m of ["--kb-amber-500", "--kb-green-400", "--kb-teal-600"]) {
      expect(hits.some((h) => h.includes(m))).toBe(true);
    }
    await rm(root, { recursive: true, force: true });
  });

  test("paletteRefs scans reset.css and accepts non-palette vars", async () => {
    const root = await fixture({
      "ok.css":
        "/* Anatomy: .kb-ok */\n.kb-ok { a: var(--kb-color-fg); b: var(--kb-space-2); c: var(--kb-badge-radius); }\n",
    });
    expect(await paletteRefs(root)).toEqual([]);
    await writeFile(join(root, "reset.css"), "html { color: rgb(0 0 0); }");
    expect(await paletteRefs(root)).toHaveLength(1);
    await rm(root, { recursive: true, force: true });
  });

  test("component css takes sizing, type and motion from tokens", async () => {
    expect(await rawStyleValues(src)).toEqual([]);
  });

  test("rawStyleValues flags restyle literals and keeps hairlines, zero and em", async () => {
    const root = await fixture({
      "raw.css": `/* Anatomy: .kb-raw */
.kb-raw {
  height: 40px;
  padding: 0.125rem var(--kb-space-2);
  font-size: 15px;
  font-weight: 600;
  border-radius: 10px;
  transition: color 120ms ease, background-color var(--kb-motion-duration-base) var(--kb-motion-easing-standard);
  border: 1px solid var(--kb-color-border);
  outline-offset: -2px;
  inline-size: calc(var(--kb-switch-height) - 2px);
  margin: 0;
  padding-inline-start: 1.4em;
  background: linear-gradient(180deg, red, blue);
  transition-duration: 0s;
}
@media (max-width: 580px) { .kb-raw { min-height: var(--kb-button-touch-min); } }
`,
    });
    const hits = await rawStyleValues(root);
    for (const m of ["height: 40px", "padding: 0.125rem", "font-size: 15px", "font-weight: 600"]) {
      expect(hits.some((h) => h.endsWith(m))).toBe(true);
    }
    for (const m of ["border-radius: 10px", "transition: 120ms", "transition: ease"]) {
      expect(hits.some((h) => h.endsWith(m))).toBe(true);
    }
    expect(hits).toHaveLength(7);
    await rm(root, { recursive: true, force: true });
  });

  test("panel never clips; only its decorative layers filter or blur", async () => {
    const css = await readFile(join(src, "components", "panel.css"), "utf8");
    expect(css).not.toContain("clip-path");
    expect(css).not.toContain("polygon(");
    const rules = css.split("}").map((r) => r.trim());
    const selectorsWith = (prop: string) =>
      rules
        .filter((r) => new RegExp(`(^|[;{\\s])${prop}:`).test(r))
        .map((r) => r.slice(0, r.indexOf("{")).trim());
    for (const sel of selectorsWith("filter")) expect(sel).toMatch(/\.kb-panel-glow$/);
    for (const sel of selectorsWith("backdrop-filter")) expect(sel).toMatch(/\.kb-panel-plate$/);
    const root = css.match(/\.kb-panel \{[^}]*\}/)?.[0] ?? "";
    expect(root).not.toMatch(/filter|overflow/);
    expect(root).toContain("border-radius: var(--kb-panel-radius)");
  });

  test("opaque panel drops the glass and paints its fill on a solid base", async () => {
    const css = await readFile(join(src, "components", "panel.css"), "utf8");
    const opaque = css.match(/\.kb-panel\[data-opaque\] > \.kb-panel-plate \{[^}]*\}/)?.[0] ?? "";
    expect(opaque).toContain("backdrop-filter: none");
    expect(opaque).toContain("var(--_panel-sheen)");
    expect(opaque).toContain("var(--_panel-bg)");
    expect(opaque).toMatch(/var\(--kb-panel-background-opaque\);/);
    expect(css.split("\n")[0]).toContain("[data-opaque]");
  });

  test("anatomyRoots throws without an anatomy comment", async () => {
    const root = await fixture({ "x.css": ".kb-x { color: red; }\n" });
    await expect(anatomyRoots(root)).rejects.toThrow("first line must be an Anatomy comment");
    await rm(root, { recursive: true, force: true });
  });

  test("anatomyRoots throws when the root is not a selector in the body", async () => {
    const root = await fixture({
      "x.css": "/* Anatomy: .kb-x */\n.kb-x-part { color: red; }\n",
    });
    await expect(anatomyRoots(root)).rejects.toThrow("anatomy root .kb-x not found in selectors");
    await rm(root, { recursive: true, force: true });
  });

  test("buildCss removes stale files from dist", async () => {
    const out = await mkdtemp(join(tmpdir(), "kbui-css-stale-"));
    await writeFile(join(out, "stale.css"), "");
    await buildCss(src, out);
    expect(await readdir(out)).not.toContain("stale.css");
    await rm(out, { recursive: true, force: true });
  });

  // Native <legend> ignores parent flex/grid gap; margin-block-end is required.
  test("fieldset legend applies bottom margin when visible", async () => {
    const fieldsetCss = await readFile(join(src, "components", "fieldset.css"), "utf8");
    expect(fieldsetCss).toContain(".kb-fieldset-legend:not(.kb-sr-only)");
    expect(fieldsetCss).toContain("margin-block-end: var(--kb-fieldset-gap)");
  });

  test("button paint defaults preserve existing borders and elevation without adding an edge", async () => {
    const css = await readFile(join(dist, "styles.css"), "utf8");
    expect(css).toContain("--kb-button-edge-size:0px");
    expect(css).toContain("--kb-button-secondary-border:initial");
    expect(css).toContain(
      "border-color:var(--kb-button-secondary-border,var(--kb-surface-flush-border))",
    );
    expect(css).toContain("--kb-button-hover-shadow:initial");
    for (const variant of ["primary", "secondary"]) {
      expect(css).toContain(`var(--kb-button-${variant}-edge)`);
    }
  });

  test("component focus rings cannot hard-code the default color", async () => {
    const dir = join(src, "components");
    for (const file of await readdir(dir)) {
      if (!file.endsWith(".css")) continue;
      expect(await readFile(join(dir, file), "utf8"), file).not.toMatch(
        /\boutline\s*:\s*2px\s+solid\s+currentColor\b/i,
      );
    }
  });

  test("every component stylesheet references only defined tokens and styles.css imports stay sorted", async () => {
    const bundled = await readFile(join(dist, "styles.css"), "utf8");
    const definedVars = new Set(
      [...bundled.matchAll(/(--kb-[a-z0-9-]+)\s*:/g)].map((match) => match[1]),
    );
    const runtimeVars = new Set([
      "--kb-panel-size",
      "--kb-switch-off-color",
      "--kb-switch-on-color",
    ]);
    const files = (await readdir(join(src, "components"))).filter((f) => f.endsWith(".css")).sort();
    for (const file of files) {
      const css = await readFile(join(src, "components", file), "utf8");
      const refs = [...css.matchAll(/var\(\s*(--kb-[a-z0-9-]+)/g)]
        .map((match) => match[1])
        .filter((ref): ref is string => ref !== undefined && !runtimeVars.has(ref));
      for (const ref of refs) {
        expect(definedVars.has(ref), `${file}: ${ref}`).toBe(true);
      }
    }
    const stylesCss = await readFile(join(src, "styles.css"), "utf8");
    const imports = [...stylesCss.matchAll(/@import "\.\/components\/([^"]+)"/g)].map((m) => m[1]);
    expect(imports).toEqual(files);
  });

  test("controls, overlays, and animated surfaces preserve state specificity, forced-colors, and reduced-motion rules", async () => {
    const read = (file: string) => readFile(join(src, "components", file), "utf8");
    const inputCss = await read("input.css");
    expect(inputCss).toContain(".kb-input[data-invalid] .kb-input-control:focus-visible");
    expect(inputCss).toContain(
      ".kb-input:not([data-invalid]) .kb-input-control:hover:not(:disabled):not(:focus-visible)",
    );
    expect(forcedColors(inputCss)).toMatch(/\.kb-input-control[^{]*\{[^}]*background: field;/);

    const textareaCss = await read("textarea.css");
    expect(textareaCss).toContain(".kb-textarea[data-invalid] .kb-textarea-control:focus-visible");
    expect(textareaCss).toContain(".kb-textarea[data-readonly] .kb-textarea-control:focus-visible");
    expect(textareaCss).toContain(
      ".kb-textarea:not([data-invalid]) .kb-textarea-control:hover:not(:disabled):not(:focus-visible)",
    );

    const menuCss = await read("menu.css");
    expect(forcedColors(menuCss)).toMatch(/\.kb-menu\s*\{[^}]*border: 1px solid canvastext;/);
    expect(menuCss).not.toMatch(/\.kb-menu-item\[data-highlighted\]\s*\{/);
    expect(menuCss).toContain(".kb-menu-item[data-highlighted]:not([data-disabled])");
    expect(menuCss).toContain("var(--kb-surface-ghost-bg-hover)");

    for (const [file, enter] of [
      ["popover.css", "spring-engage"],
      ["menu.css", "spring-engage"],
      ["tooltip.css", "spring-press"],
    ] as const) {
      const css = await read(file);
      const motion = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"));
      expect(motion, file).toMatch(
        /@supports \(transition-timing-function: linear\(0, 1\)\)[\s\S]*easing-spring-snap/,
      );
      expect(motion, file).toContain(`var(--kb-motion-easing-${enter})`);
    }

    const toastCss = await read("toast.css");
    expect(toastCss).toMatch(/\.kb-toast \{[^}]*touch-action: pan-y pinch-zoom/);
    expect(toastCss).toContain('.kb-toast[data-ending-style][data-kb-swipe-out="right"]');
    expect(toastCss).toMatch(/\.kb-toast\[data-kb-swiping\][^{]*\{[^}]*user-select: none/);
    expect(reducedMotion(toastCss)).toMatch(
      /\.kb-toast\[data-ending-style\]\[data-kb-swipe-out\][^{]*\{[^}]*transform: none/,
    );
    expect(toastCss).not.toContain("data-swipe-direction");

    // Inner content motion stays optional and depth-scaled; Menu rows fade without moving.
    for (const [file, name] of [
      ["menu.css", "kb-menu-content-enter"],
      ["popover.css", "kb-popover-content-enter"],
      ["toast.css", "kb-toast-content-enter"],
    ] as const) {
      const css = await read(file);
      const use = css.indexOf(`animation: ${name}`);
      expect(use, file).toBeGreaterThan(
        css.lastIndexOf("@media (prefers-reduced-motion: no-preference)", use),
      );
      expect(
        css.lastIndexOf("@media (prefers-reduced-motion: no-preference)", use),
        file,
      ).toBeGreaterThan(-1);
      expect(css.slice(use, use + 200), file).toContain("var(--kb-surface-depth-motion)");
    }
    expect(menuCss.slice(menuCss.indexOf("@keyframes kb-menu-content-enter"))).not.toMatch(
      /^[^}]*translate/,
    );
    expect(await read("popover.css")).toContain(':has([data-kb-resin-mode="webgl"])');

    // Overlay focus rings follow text color, matching Button and Link.
    for (const file of ["menu.css", "popover.css", "toast.css"]) {
      expect(await read(file), file).not.toContain("var(--kb-color-ring)");
    }

    const numberfieldCss = await read("numberfield.css");
    expect(forcedColors(numberfieldCss)).toMatch(
      /\.kb-numberfield-input:focus-visible[^{}]*\{[^}]*outline-color: highlight/,
    );
    expect(forcedColors(numberfieldCss)).toMatch(
      /\.kb-numberfield\[data-disabled\] \.kb-numberfield-group[^{}]*\{[^}]*border-color: graytext/,
    );

    const radiogroupCss = await read("radiogroup.css");
    expect(radiogroupCss).toContain(
      ".kb-radiogroup[data-invalid] .kb-radiogroup-control:not([data-checked])",
    );
    expect(radiogroupCss).toContain(
      '.kb-radiogroup[data-appearance="segmented"][data-invalid] .kb-radiogroup-options',
    );

    const fileinputCss = await read("fileinput.css");
    expect(fileinputCss).toContain(".kb-fileinput[data-invalid] .kb-fileinput-trigger");

    const selectCss = await read("select.css");
    expect(forcedColors(selectCss)).toMatch(
      /\.kb-select\[data-invalid\] \.kb-select-control[^{}]*\{[^}]*border-color: highlight/,
    );
    expect(forcedColors(selectCss)).toMatch(
      /\.kb-select\[data-disabled\] \.kb-select-control[^{}]*\{[^}]*border-color: graytext/,
    );

    const comboboxCss = await read("combobox.css");
    expect(comboboxCss).toMatch(
      /\.kb-combobox:not\(\[data-disabled\]\):not\(\[data-readonly\]\):not\(\[data-invalid\]\)\s+\.kb-combobox-shell:hover:not\(:focus-within\)/,
    );
    expect(comboboxCss).not.toContain("outline-color: var(--kb-color-danger)");
    expect(forcedColors(comboboxCss)).toMatch(
      /\.kb-combobox\[data-invalid\] \.kb-combobox-shell[^{}]*\{[^}]*border-color: highlight/,
    );

    const multiselectCss = await read("multiselect.css");
    expect(multiselectCss).toMatch(
      /\.kb-multiselect:not\(\[data-disabled\]\):not\(\[data-readonly\]\):not\(\[data-invalid\]\)\s+\.kb-multiselect-shell:hover:not\(:focus-within\)/,
    );
    expect(multiselectCss).not.toContain("outline-color: var(--kb-color-danger)");
    expect(forcedColors(multiselectCss)).toMatch(
      /\.kb-multiselect\[data-invalid\] \.kb-multiselect-shell[^{}]*\{[^}]*border-color: highlight/,
    );

    const buttonCss = await read("button.css");
    expect(forcedColors(buttonCss)).toMatch(
      /\.kb-button:focus-visible[^{}]*\{[^}]*outline-color: highlight/,
    );
    expect(forcedColors(buttonCss)).not.toContain("var(--kb-color-danger)");

    const switchCss = await read("switch.css");
    expect(forcedColors(switchCss)).toMatch(
      /\.kb-switch\[data-invalid\] \.kb-switch-control \+ \.kb-switch-track[^{}]*\{[^}]*border-color: highlight/,
    );
    expect(forcedColors(switchCss)).toMatch(
      /\.kb-switch \.kb-switch-control:disabled \+ \.kb-switch-track[^{}]*\{[^}]*border-color: graytext/,
    );

    for (const file of [
      "dialog.css",
      "scrollarea.css",
      "tooltip.css",
      "callout.css",
      "togglegroup.css",
      "badge.css",
      "kbd.css",
      "commandpalette.css",
      "stepper.css",
      "status.css",
    ]) {
      expect(forcedColors(await read(file)), file).toMatch(
        /(?:color|background|border|outline|display|box-shadow)[^:;{}]*: [^;]+;/,
      );
    }

    for (const file of [
      "combobox.css",
      "multiselect.css",
      "code.css",
      "progress.css",
      "spinner.css",
      "skeleton.css",
      "emptystate.css",
      "toast.css",
      "treelist.css",
      "filterchip.css",
      "togglebutton.css",
    ]) {
      const css = await read(file);
      expect(reducedMotion(css), file).toMatch(
        /(?:animation|transition)(?:-duration)?: (?:none|0s)/,
      );
      expect(forcedColors(css), file).toMatch(
        /(?:color|background|border|outline|display|box-shadow)[^:;{}]*: [^;]+;/,
      );
    }
  });
  test("tactile trigger styles preserve vertical scrolling and pinch zoom", async () => {
    for (const name of [
      "button",
      "confirmaction",
      "togglebutton",
      "togglegroup",
      "filterchip",
      "copyabletext",
      "link",
      "toolbar",
    ]) {
      const css = await readFile(join(import.meta.dir, "components", `${name}.css`), "utf8");
      expect(css, name).toContain("touch-action: pan-y pinch-zoom");
      expect(css, name).not.toContain("touch-action: manipulation");
    }
  });

  test("form wells, indicators and flat containers share the surface levels", async () => {
    const read = (file: string) => readFile(join(src, "components", file), "utf8");
    const forcedBlock = (css: string) =>
      css.slice(css.lastIndexOf("@media (forced-colors: active)"));
    const wellShadow = "var(--kb-surface-depth-field-shadow, var(--kb-surface-recessed-shadow))";
    for (const file of [
      "input.css",
      "textarea.css",
      "select.css",
      "combobox.css",
      "multiselect.css",
      "numberfield.css",
      "fileinput.css",
    ]) {
      const css = await read(file);
      for (const token of ["var(--kb-surface-recessed-face)", wellShadow])
        expect(css, `${file} ${token}`).toContain(token);
      expect(css, file).not.toContain("var(--kb-material-field-shadow)");
    }

    expect(tokens.numberfield.background.$value).toBe("{surface.recessed.bg}");
    expect(tokens.numberfield.border.$value).toBe("{surface.recessed.border}");

    const checkbox = await read("checkbox.css");
    expect(checkbox).toContain("var(--kb-surface-flush-shadow)");
    expect(checkbox).toContain("var(--kb-material-action-sheen)");
    expect(checkbox).toMatch(/\.kb-checkbox-tick[^{}]*\{[^}]*stroke-linecap: round/);
    expect(checkbox).toMatch(
      /drop-shadow\([^;]*--kb-depth-lift-scale[^;]*--kb-material-fill-sheen/,
    );
    const motion = checkbox.split(
      "@media (prefers-reduced-motion: no-preference) and (forced-colors: none)",
    )[1];
    expect(motion).toMatch(
      /visibility calc\(var\(--kb-motion-duration-fast\) \* var\(--kb-surface-depth-motion\)/,
    );
    expect(motion).toMatch(/stroke-dashoffset[^;]*--kb-surface-depth-motion/);
    expect(motion).toMatch(/:checked[^{}]*\.kb-checkbox-tick\s*\{[^}]*stroke-dashoffset: 0/);
    expect(checkbox).toContain("var(--kb-motion-duration-spring-press)");
    expect(checkbox).toContain("var(--kb-depth-lift-scale)");
    expect(checkbox).toMatch(
      /:is\(:checked, :indeterminate\) \+ \.kb-checkbox-mark \{[^}]*var\(--kb-surface-raised-shadow\)/,
    );
    const radio = await read("radiogroup.css");
    expect(radio).toContain(wellShadow);
    expect(radio).toMatch(/\.kb-radiogroup-indicator \{[^}]*var\(--kb-surface-raised-shadow\)/);

    for (const [file, root, well, focus] of [
      ["input.css", "kb-input", "kb-input-control", ".kb-input-control:focus-visible"],
      [
        "select.css",
        "kb-select",
        "kb-select-control",
        ".kb-select-control:focus-visible:not([data-pointer-focus])",
      ],
      ["numberfield.css", "kb-numberfield", "kb-numberfield-group", ""],
      ["togglegroup.css", "kb-togglegroup", "", ""],
    ] as const) {
      const css = await read(file);
      const target = well ? ` .${well}` : "";
      for (const state of ["proposed", "committed"])
        expect(css, `${file} ${state}`).toContain(
          `.${root}[data-kb-surface-state="${state}"]${target}`,
        );
      expect(css, file).toContain("var(--kb-surface-state-proposed-border)");
      expect(css, file).toContain("var(--kb-surface-state-committed-border)");
      expect(forcedBlock(css), file).toContain(`.${root}[data-kb-surface-state="committed"]`);
      if (focus) {
        const mirrored = `.${root}[data-kb-surface-state] ${focus}`;
        expect(css.slice(0, css.lastIndexOf("@media (forced-colors: active)")), file).toContain(
          mirrored,
        );
        expect(forcedBlock(css), file).toContain(mirrored);
      }
    }

    const reset = await readFile(join(src, "reset.css"), "utf8");
    for (const depth of ["subtle", "expressive", "off"])
      expect(reset).toMatch(
        new RegExp(`\\[data-kb-depth="${depth}"\\]\\) \\{[^}]*--kb-surface-depth-field-shadow`),
      );
    expect(reset).toMatch(
      /@media \(prefers-reduced-motion: reduce\), \(forced-colors: active\) \{[^}]*\{(?![^}]*--kb-surface-depth-field-shadow)[^}]*\}/,
    );
    expect(reset).toMatch(
      /@media \(forced-colors: active\) \{[^}]*--kb-surface-depth-field-shadow: none/,
    );

    for (const file of [
      "fieldset.css",
      "form.css",
      "formsection.css",
      "formactions.css",
      "errorsummary.css",
    ])
      expect(await read(file), file).not.toMatch(/box-shadow|kb-surface-(?:recessed|flush|raised)/);
  });
});

test("CSS policy inspects declaration values only and respects nested fallback boundaries", () => {
  const css = `/* #abc var(--kb-gray-500) */
  #abc { content: "height: 40px; #fff"; background: url(#abc);
    padding: var(--space, calc(4px + 8px)) 5px;
    color: var(--ink, #123);
  }`;
  expect(paletteRefsIn(css, "x")).toEqual(["x: #123"]);
  expect(rawStyleValuesIn(css, "x")).toEqual(["x: padding: 5px"]);
});

test("CSS function names are case insensitive", () => {
  const css = ".x { color: VAR(--kb-red-500); padding: VAR(--space, 8px); }";
  expect(paletteRefsIn(css, "x")).toHaveLength(1);
  expect(rawStyleValuesIn(css, "x")).toEqual([]);
});
