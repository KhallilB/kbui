import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadDocumentationExamples } from "../apps/storybook/catalog/documentation";
import { requiresBrowserChecks } from "./ci-scope";

export type Step = { name: string; command: string[]; env?: Record<string, string> };
// Component name to its non-test imports.
type Sources = Record<string, string[]>;
// Component name to its story file names, placement stories included.
type Stories = Record<string, string[]>;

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
  const users = new Map<string, Set<string>>();
  for (const [user, imports] of Object.entries(sources)) {
    for (const path of imports) {
      const name = path.match(/^\.\.\/([^/]+)(?:\/|$)/)?.[1];
      if (!name) continue;
      if (!users.has(name)) users.set(name, new Set());
      users.get(name)?.add(user);
    }
  }
  const affected = new Set<string>();
  const add = (name: string) => {
    if (affected.has(name)) return;
    affected.add(name);
    for (const user of users.get(name) ?? []) add(user);
  };
  const own: string[] = [];
  for (const path of paths) {
    const name = componentFor(path, sources);
    if (!name) {
      if (/^packages\/react\/src\/(utils|motion)\/.*\.tsx?$/.test(path) && !testOnly.test(path)) {
        const shared = path.replace("packages/react/src/", "../../").replace(/\.tsx?$/, "");
        // Prefer real consumers and cap common hooks at three representative stories.
        const fallback = ["Button", "Dialog", "Combobox"].filter((key) => key in sources);
        const candidates = new Set([...fallback, ...Object.keys(sources)]);
        const users = [...candidates].filter((key) => sources[key]?.includes(shared));
        own.push(...(users.length ? users.slice(0, 3) : fallback));
      }
      continue;
    }
    if (testOnly.test(path) || path.endsWith(".md")) own.push(name);
    else add(name);
  }
  return [...new Set([...affected, ...own])].sort();
}

export function plan(paths: string[], sources: Sources, storyFiles: Stories): Step[] {
  const build = { name: "build", command: ["bun", "run", "build"] };
  const examples = {
    name: "examples",
    command: ["bun", "run", "--filter", "@kb.ui/storybook", "verify:code"],
  };
  const markdown = paths.filter((path) => /\.mdx?$/i.test(path));
  const compile =
    markdown.length > 0 &&
    loadDocumentationExamples(resolve(import.meta.dir, ".."), markdown).length > 0;
  if (markdown.length && markdown.length === paths.length && !requiresBrowserChecks(paths)) {
    const docs = {
      name: "documentation",
      command: [
        "bun",
        "test",
        "scripts/public-audit.test.ts",
        "scripts/neutrality.test.ts",
        "scripts/feature-docs.test.ts",
        "scripts/release.test.ts",
        "apps/storybook/stories/documentation-source.test.ts",
        ...(paths.includes("packages/react/README.md")
          ? ["apps/storybook/stories/component-reference.test.ts"]
          : []),
      ],
    };
    return compile ? [build, docs, examples] : [docs];
  }
  const repository = ["bun", "test", "scripts", "apps/storybook/stories"];
  if (!paths.some((path) => path.startsWith("scripts/perf-measure")))
    repository.push("--path-ignore-patterns=**/perf-measure.test.ts");
  const steps: Step[] = [
    build,
    ...(compile ? [examples] : []),
    { name: "lint", command: ["bun", "run", "lint"] },
    { name: "types", command: ["bun", "run", "typecheck"] },
    { name: "packages", command: ["bun", "run", "--filter", "./packages/*", "test"] },
    { name: "repository", command: repository },
  ];
  const stories = affectedComponents(paths, sources).flatMap((name) =>
    (storyFiles[name] ?? []).map((file) => `../../${componentRoot}/${name}/${file}`),
  );
  if (stories.length === 0) return steps;
  // Keep frame-sensitive stories on one browser worker per shard.
  const vitest = ["bun", "run", "--cwd", "apps/storybook", "vitest", "run", "--maxWorkers=1"];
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

export function readComponents(root: string): { sources: Sources; stories: Stories } {
  const ts = new Bun.Transpiler({ loader: "ts" });
  const tsx = new Bun.Transpiler({ loader: "tsx" });
  const sources: Sources = {};
  const stories: Stories = {};
  for (const entry of readdirSync(resolve(root, componentRoot), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const directory = resolve(root, componentRoot, entry.name);
    const files = readdirSync(directory).sort();
    stories[entry.name] = files.filter((file) => file.endsWith(".stories.tsx"));
    sources[entry.name] = files
      .filter((file) => /\.tsx?$/.test(file) && !testOnly.test(file))
      .flatMap((file) => {
        const parser = file.endsWith(".tsx") ? tsx : ts;
        return parser.scan(readFileSync(resolve(directory, file))).imports.map(({ path }) => path);
      });
  }
  return { sources, stories };
}

if (import.meta.main) {
  const root = resolve(import.meta.dir, "..");
  const base = process.argv[2] ?? "origin/main";
  const paths = changedPaths(base, root);
  const { sources, stories } = readComponents(root);
  const components = affectedComponents(paths, sources);
  console.log(`${paths.length} changed files since ${base}`);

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

  const steps = plan(paths, sources, stories);
  const browser = steps.filter(({ name }) => name === "stories" || name === "themes");
  console.log(
    browser.length
      ? `Browser checks: ${components.filter((name) => stories[name]?.length).join(", ")}`
      : "Browser checks skipped. No local component stories selected.",
  );
  const build = steps.find((step) => step.name === "build");
  const quick = steps.filter((step) => step !== build && !browser.includes(step));
  let passed = !build || (await run(build));
  if (passed) passed = (await Promise.all(quick.map(run))).every(Boolean);
  // Browsers run alone, and only once the cheap checks are clean.
  for (const step of browser) if (passed) passed = await run(step);
  if (!passed) process.exit(1);
  if (requiresBrowserChecks(paths)) console.log("The full browser suites run in CI.");
}
