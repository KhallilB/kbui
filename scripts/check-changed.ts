import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export type Step = { name: string; command: string[]; env?: Record<string, string> };
// Component name to its non-test source text.
type Sources = Record<string, string>;

const componentRoot = "packages/react/src/components";
const testOnly = /\.(?:test|stories)\.tsx?$/;

function componentFor(path: string, sources: Sources): string | undefined {
  const name =
    path.match(/^packages\/react\/src\/components\/([^/]+)\//)?.[1] ??
    path.match(/^packages\/react\/docs\/components\/([^/]+)\.md$/)?.[1] ??
    path.match(/^packages\/css\/src\/components\/([^/]+)\.css$/)?.[1];
  return Object.keys(sources).find((key) => key.toLowerCase() === name?.toLowerCase());
}

export function affectedComponents(paths: string[], sources: Sources): string[] {
  const affected = new Set<string>();
  const add = (name: string) => {
    if (affected.has(name)) return;
    affected.add(name);
    for (const [user, source] of Object.entries(sources))
      if (source.includes(`from "../${name}/`)) add(user);
  };
  const own: string[] = [];
  for (const path of paths) {
    const name = componentFor(path, sources);
    if (!name) continue;
    if (testOnly.test(path) || path.endsWith(".md")) own.push(name);
    else add(name);
  }
  return [...new Set([...affected, ...own])].sort();
}

export function plan(paths: string[], sources: Sources): Step[] {
  const steps: Step[] = [
    { name: "lint", command: ["bun", "run", "lint"] },
    { name: "types", command: ["bun", "run", "typecheck"] },
    { name: "packages", command: ["bun", "run", "--filter", "./packages/*", "test"] },
    { name: "repository", command: ["bun", "test", "scripts", "apps/storybook/stories"] },
  ];
  const stories = affectedComponents(paths, sources).map(
    (name) => `../../${componentRoot}/${name}/${name}.stories.tsx`,
  );
  if (stories.length === 0) return steps;
  // Two workers: browser timing tests fail on an overloaded machine.
  const vitest = ["bun", "run", "--cwd", "apps/storybook", "vitest", "run", "--maxWorkers=2"];
  return [
    ...steps,
    {
      name: "stories",
      command: [...vitest, "--project", "chromium", ...stories],
      env: { KBUI_STORYBOOK_INTERNAL: "1" },
    },
    { name: "themes", command: [...vitest, "--config", "vitest.themes.config.ts", ...stories] },
  ];
}

export function changedPaths(base: string, cwd: string): string[] {
  const git = (...args: string[]) => {
    const result = Bun.spawnSync(["git", ...args], { cwd });
    if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
    return result.stdout.toString();
  };
  const fork = git("merge-base", base, "HEAD").trim();
  return [
    ...git("diff", "--no-ext-diff", "--no-renames", "--name-only", "-z", fork, "--").split("\0"),
    ...git("ls-files", "--others", "--exclude-standard", "-z").split("\0"),
  ]
    .filter(Boolean)
    .sort();
}

function readSources(root: string): Sources {
  return Object.fromEntries(
    readdirSync(resolve(root, componentRoot), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map(({ name }) => {
        const directory = resolve(root, componentRoot, name);
        const files = readdirSync(directory).filter(
          (file) => /\.tsx?$/.test(file) && !testOnly.test(file),
        );
        return [name, files.map((file) => readFileSync(resolve(directory, file), "utf8")).join()];
      }),
  );
}

if (import.meta.main) {
  const root = resolve(import.meta.dir, "..");
  const base = process.argv[2] ?? "origin/main";
  const paths = changedPaths(base, root);
  const sources = readSources(root);
  const components = affectedComponents(paths, sources);
  console.log(`${paths.length} changed files since ${base}`);
  console.log(`Browser checks: ${components.join(", ") || "none"}`);

  const run = async ({ name, command, env }: Step) => {
    const start = performance.now();
    const child = Bun.spawn(command, {
      cwd: root,
      env: { ...process.env, ...env },
      stdout: "pipe",
      stderr: "pipe",
    });
    const [stdout, stderr, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    const seconds = ((performance.now() - start) / 1000).toFixed(0);
    console.log(`${code === 0 ? "pass" : "FAIL"}  ${name} (${seconds}s)`);
    if (code !== 0) console.log(`${stdout}${stderr}`);
    return code === 0;
  };

  const steps = plan(paths, sources);
  const browser = steps.filter(({ name }) => name === "stories" || name === "themes");
  const quick = steps.filter((step) => !browser.includes(step));
  let passed = await run({ name: "build", command: ["bun", "run", "build"] });
  if (passed) passed = (await Promise.all(quick.map(run))).every(Boolean);
  // Browsers run alone, and only once the cheap checks are clean.
  for (const step of browser) if (passed) passed = await run(step);
  if (!passed) process.exit(1);
  console.log("The full browser suites run in CI.");
}
