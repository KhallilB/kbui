import { expect, test } from "bun:test";
import { verifyRemoval } from "./experiment-removal";

test("only the approved removal and a complete backup qualify", () => {
  const paths = new Map([
    ["experiments/a.ts", "aaa"],
    ["vite.experiments.config.ts", "bbb"],
  ]);
  const read = (path: string) => paths.get(path);
  expect(() => verifyRemoval("expected", "expected", paths, read)).not.toThrow();
  expect(() => verifyRemoval("changed", "expected", paths, read)).toThrow("diff");
  expect(() => verifyRemoval("expected", "expected", paths, () => undefined)).toThrow("backup");
  expect(() => verifyRemoval("expected", "expected", paths, () => "aaa")).toThrow("backup");
  expect(() => verifyRemoval("expected", "expected", new Map(), read)).toThrow("empty");
});
