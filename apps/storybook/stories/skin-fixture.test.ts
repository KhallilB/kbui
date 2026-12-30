import { describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import tokens from "../../../packages/tokens/tokens.json";
import { withSkinFixture } from "./skin-fixture";
import { skinFixture } from "./skin-fixture-values";

const documented = new Set(
  Object.entries(tokens)
    .filter(([group]) => group === "panel" || group === "status")
    .flatMap(([group, node]) => Object.keys(node).map((key) => `--kb-${group}-${key}`)),
);

describe("skin fixture", () => {
  test("sets documented --kb-panel-* and --kb-status-* properties only", () => {
    const keys = Object.keys(skinFixture);
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) expect(documented.has(key), key).toBe(true);
  });

  test("wrapper sets only scoped inline declarations without important overrides", () => {
    const fragment = JSDOM.fragment(
      renderToStaticMarkup(withSkinFixture(() => createElement("span"))),
    );
    const wrapper = fragment.querySelector<HTMLElement>('[data-skin="fixture"]');
    if (!wrapper) throw new Error("Missing skin fixture wrapper");
    expect(fragment.querySelector("style")).toBeNull();
    expect(Array.from(wrapper.style).sort()).toEqual(Object.keys(skinFixture).sort());
    for (const [name, value] of Object.entries(skinFixture)) {
      expect(wrapper.style.getPropertyValue(name)).toBe(value);
      expect(wrapper.style.getPropertyPriority(name)).toBe("");
      expect(value).not.toMatch(/!\s*important/i);
    }
  });
});
