import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadCsf } from "storybook/internal/csf-tools";
import { recipeDefinitions } from "../catalog/content";
import { flowFacts as intakeFacts } from "./intake-flow/facts";
import { ruleMeta as intake } from "./intake-flow/rules";
import { flowFacts } from "./list-detail-flow/facts";
import { ruleMeta as listDetail, type RuleMeta } from "./list-detail-flow/rules";
import { verifyRule } from "./verify-rule";

const facts: Record<string, { async: boolean; gaps: object }> = { ...flowFacts, ...intakeFacts };
const contracts = { intake, "list-detail": listDetail };

test("every flow recipe runs its shared flow contract, and only those recipes do", () => {
  expect(recipeDefinitions.find((recipe) => recipe.name === "RequestIntake")?.flow).toBe("intake");
  expect(Object.keys(intake).sort()).toEqual([
    "application-validation",
    "assignment",
    "edit",
    "empty-directory",
    "prepare",
    "reset",
    "validation",
  ]);
  expect(intakeFacts.RequestIntake.async).toBe(false);
  const families = new Set(recipeDefinitions.map((recipe) => recipe.flow));
  expect(families.size).toBeGreaterThan(0);
  for (const family of families) {
    const folder = new URL(`./${family}-flow/`, import.meta.url);
    const files = readdirSync(folder).filter((name) => name.endsWith(".stories.tsx"));
    const recipes = recipeDefinitions.filter((recipe) => recipe.flow === family);
    const familyLabel = `${family[0]?.toUpperCase() ?? ""}${family.slice(1)} flow`;
    expect(files.sort()).toEqual(recipes.map((recipe) => `${recipe.name}.stories.tsx`).sort());
    for (const name of files) {
      const fileName = fileURLToPath(new URL(name, folder));
      const source = readFileSync(fileName, "utf8");
      const csf = loadCsf(source, { fileName, makeTitle: (title) => title }).parse();
      const recipe = name.replace(".stories.tsx", "");
      expect(facts[recipe]?.gaps, recipe).toEqual({});
      expect(csf.meta.title).toBe(`Validation/${familyLabel}/${recipe}`);
      const expected = Object.entries<RuleMeta>(contracts[family])
        .filter(([, rule]) => !rule.requires || facts[recipe]?.async)
        .map(([id]) => id)
        .sort();
      const registered = csf.stories.map((story) => {
        expect(story.tags ?? [], story.id).not.toContain("!test");
        return story.id.split("--")[1];
      });
      expect(registered.sort(), name).toEqual(expected);
      const calls = Object.values(csf._storyExports).map((node) => {
        const init = node.type === "VariableDeclarator" ? node.init : undefined;
        if (
          init?.type !== "CallExpression" ||
          init.callee.type !== "Identifier" ||
          init.callee.name !== "story"
        )
          throw new Error(`${name} must export executable flow stories`);
        const arg = init.arguments[0];
        return arg?.type === "StringLiteral" ? arg.value : undefined;
      });
      expect(calls.sort(), name).toEqual(expected);
      expect(csf._ast.program.body.at(-1), name).toMatchObject({
        type: "ExpressionStatement",
        expression: { type: "CallExpression", callee: { type: "Identifier", name: "complete" } },
      });
    }
  }
});

test("a known gap can only excuse the declared failure", async () => {
  const run = (error?: Error) =>
    verifyRule("Inbox reply", "Missing reply", async () => {
      if (error) throw error;
    });
  const unexpected = new Error("Disconnected input");
  await expect(run(unexpected)).rejects.toBe(unexpected);
  await expect(run()).rejects.toThrow("now passes");
  await run(new Error("Missing reply"));
});
