import { expect, test } from "bun:test";
import tokens from "../../../packages/tokens/tokens.json";
import { resolveTheme, storybookThemes } from "../.storybook/theme";
import { contrast } from "./contrast";

test("system preference follows OS while explicit choices stay stable", () => {
  expect(resolveTheme("system", false)).toBe("light");
  expect(resolveTheme("system", true)).toBe("dark");
  expect(resolveTheme("light", true)).toBe("light");
  expect(resolveTheme("dark", false)).toBe("dark");
});

test("Storybook chrome and docs use kbui surfaces and readable accent colors", () => {
  for (const mode of ["light", "dark"] as const) {
    const theme = storybookThemes[mode];
    const token = (name: "bg" | "surface") =>
      mode === "dark" ? tokens.color[name].$extensions["kb.dark"] : tokens.color[name].$value;
    expect(theme.appBg).toBe(token("bg"));
    expect(theme.appContentBg).toBe(token("bg"));
    expect(theme.inputBg).toBe(token("surface"));
    expect(contrast(theme.colorSecondary, theme.appBg)).toBeGreaterThanOrEqual(4.5);
  }
});
