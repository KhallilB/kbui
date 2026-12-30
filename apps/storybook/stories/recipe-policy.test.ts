import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { recipeDefinitions } from "../catalog/content";

const root = resolve(import.meta.dir, "../../..");

test("collapseBelow matches the recipe stylesheet", () => {
  const recipes = recipeDefinitions.filter((recipe) => recipe.flow === "list-detail");
  expect(recipes.length).toBeGreaterThan(0);
  for (const recipe of recipes) {
    const rem = Number.parseFloat(recipe.policy?.collapseBelow ?? "NaN");
    const sheet = recipe.files.find((file) => file.endsWith(".css"));
    if (!sheet) throw new Error(`${recipe.name} lists no stylesheet`);
    const css = readFileSync(resolve(root, sheet), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const thresholds = [...css.matchAll(/@container\s*\(\s*max-width\s*:\s*([\d.]+)rem\s*\)/g)].map(
      (m) => Number(m[1]),
    );
    expect(thresholds, recipe.name).toContain(Number((rem - 0.01).toFixed(2)));
  }
});
