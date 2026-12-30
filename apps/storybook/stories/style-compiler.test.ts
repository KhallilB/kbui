import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { defaultCatalogSkin, presetComponentCss } from "../site/catalog-skin";
import { compileComponentStyle } from "../site/style-compiler";

test("Tailwind compiles real utilities, variants and arbitrary values without Preflight", async () => {
  const theme = readFileSync(require.resolve("tailwindcss/theme.css"), "utf8");
  const css = await compileComponentStyle(
    "tailwind",
    "bg-[#123456] px-8 hover:bg-black dark:text-white rounded-none",
    theme,
  );
  expect(css).toContain("#123456");
  expect(css).toContain("padding-inline");
  expect(css).toContain(":hover");
  expect(css).toContain("[data-theme=dark]");
  expect(css).not.toContain("box-sizing: border-box");
});

test("CSS validates before application and preserves component selectors", async () => {
  expect(await compileComponentStyle("css", ".brand:hover { color: red; }")).toContain(
    ".brand:hover",
  );
  await expect(compileComponentStyle("css", ".brand { color: red;")).rejects.toThrow();
});

test("commented Tailwind examples never generate active utilities", async () => {
  const theme = readFileSync(require.resolve("tailwindcss/theme.css"), "utf8");
  const css = await compileComponentStyle(
    "tailwind",
    "/* Try these:\nbg-fuchsia-500 px-9\n*/\nrounded-none",
    theme,
  );
  expect(css).toContain(".rounded-none");
  expect(css).not.toContain(".bg-fuchsia-500");
  expect(css).not.toContain("padding-inline");
});

test("default CSS includes inactive component-specific examples", async () => {
  const source = presetComponentCss("Badge", defaultCatalogSkin);
  expect(source).toContain("background:");
  expect(source).toContain(".brand:hover");
  const css = await compileComponentStyle("css", source);
  const activeCss = css.replace(/\/\*[\s\S]*?\*\//g, "");
  expect(activeCss).not.toContain("background:");
  expect(activeCss).not.toContain("opacity:");
  expect(presetComponentCss("Grid", defaultCatalogSkin)).toContain("gap:");
});
