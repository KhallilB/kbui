import { expect, test } from "bun:test";
import { join } from "node:path";

test("local Storybook experiments stay out of the Git index", () => {
  const result = Bun.spawnSync(
    [
      "git",
      "ls-files",
      "--",
      "apps/storybook/experiments",
      "apps/storybook/vite.experiments.config.ts",
      "apps/storybook/dist-experiments",
    ],
    { cwd: join(import.meta.dir, "..") },
  );
  expect(result.exitCode).toBe(0);
  expect(result.stdout.toString()).toBe("");
});
