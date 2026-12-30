import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Badge, Input, Progress } from "@kb.ui/react";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadCatalogSources } from "../catalog/source";
import { componentStyleTarget } from "../site/catalog-skin";

test("every catalog family has declared live anatomy, never a guessed selector", () => {
  const root = new URL("../../../packages/css/src/components/", import.meta.url).pathname;
  const css = readdirSync(root)
    .filter((file) => file.endsWith(".css"))
    .map((file) => readFileSync(join(root, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, ""))
    .join("\n");
  const catalog = loadCatalogSources();
  expect(catalog.length).toBeGreaterThan(0);
  for (const entry of catalog)
    for (const selector of componentStyleTarget(entry.name).split(/,\s*/))
      expect(css, `${entry.name}: ${selector}`).toMatch(
        new RegExp(`${selector.replaceAll(".", "\\.")}(?![\\w-])`),
      );
  expect(() => componentStyleTarget("UnregisteredComponent")).toThrow("UnregisteredComponent");
});

test("styling targets the rendered badge, editable input and progress fill", () => {
  const root = JSDOM.fragment(
    renderToStaticMarkup(
      createElement(
        "div",
        null,
        createElement(Badge, null, "Ready"),
        createElement(Input, { label: "Title", defaultValue: "Draft" }),
        createElement(Progress, { value: 42, label: "Done", classNames: { indicator: "fill" } }),
      ),
    ),
  );
  expect(root.querySelector(componentStyleTarget("Badge"))?.textContent).toBe("Ready");
  expect(root.querySelector<HTMLInputElement>(componentStyleTarget("Input"))?.value).toBe("Draft");
  expect(root.querySelector(componentStyleTarget("Progress"))).toBe(root.querySelector(".fill"));
  expect(root.querySelector(".fill")).not.toBeNull();
});
