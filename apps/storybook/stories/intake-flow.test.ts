import { expect, test } from "bun:test";
import { recipeDefinitions } from "../catalog/content";
import { flowFacts } from "./intake-flow/facts";
import { ruleMeta } from "./intake-flow/rules";

test("RequestIntake declares its own executable flow family", () => {
  expect(recipeDefinitions.find((entry) => entry.name === "RequestIntake")?.flow).toBe("intake");
  expect(Object.keys(ruleMeta).sort()).toEqual([
    "application-validation",
    "assignment",
    "edit",
    "empty-directory",
    "prepare",
    "reset",
    "validation",
  ]);
  expect(flowFacts.RequestIntake).toEqual({ async: false, gaps: {} });
});
