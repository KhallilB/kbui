import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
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

test("Docker excludes local outputs at any depth", () => {
  const rules = new Set(
    readFileSync(join(import.meta.dir, "..", ".dockerignore"), "utf8").split("\n"),
  );
  for (const rule of [
    ".env*",
    "*.log",
    "playwright-report",
    "test-results",
    ".playwright",
    ".internal",
    ".claude",
    ".agents",
    ".codex",
    ".infigraph",
    ".waveboard",
    "AGENTS.md",
  ])
    expect(rules.has(`**/${rule}`)).toBe(true);
});

test("the docs image serves only the validated preview", () => {
  const config = (name: string) =>
    readFileSync(join(import.meta.dir, "../docker/docs", name), "utf8");
  const docker = config("Dockerfile");
  expect(docker).toContain("bun scripts/site-stage.ts --preview");
  expect(docker).toContain(
    "COPY --from=build /app/apps/storybook/dist/storybook /usr/share/nginx/storybook",
  );
  expect(config("nginx.conf")).toContain("root /usr/share/nginx/storybook;");
});
