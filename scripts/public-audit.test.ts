import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { auditIndex, reviewChangelog } from "./public-audit";

const root = join(import.meta.dir, "..");

test("every PR runs the public checks even for a new docs folder", () => {
  const ci = Bun.YAML.parse(readFileSync(join(root, ".github/workflows/ci.yml"), "utf8")) as {
    on: { pull_request?: unknown };
    jobs: { check: { if?: string; steps: { run?: string; if?: string }[] } };
  };
  expect(ci.on.pull_request).toBeNull();
  expect(ci.jobs.check.if).toBeUndefined();
  expect(ci.jobs.check.steps.some((step) => step.run === "bun run test" && !step.if)).toBe(true);
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  expect(pkg.scripts.test).toMatch(/\bbun test scripts\b/);
});

test("the Git index excludes local files and credential material", () => {
  expect(auditIndex(root)).toEqual([]);
});

test("the scan checks staged bytes and reports only paths and rules", () => {
  const cwd = mkdtempSync(join(tmpdir(), "kbui-index-"));
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
  );
  const git = (...args: string[]) => {
    expect(Bun.spawnSync(["git", ...args], { cwd, env }).exitCode).toBe(0);
  };
  try {
    git("init", "-q");
    mkdirSync(join(cwd, "new docs"));
    const doc = join(cwd, "new docs/guide.md");
    writeFileSync(doc, "Use the configured GITHUB_TOKEN");
    writeFileSync(join(cwd, ".gitignore"), "*.log\ndist/\n/waveboard.json\n");
    git("add", ".");
    const token = `ghp_${"a".repeat(36)}`;
    writeFileSync(join(cwd, "local"), token);
    expect(auditIndex(cwd)).toEqual([]);
    writeFileSync(doc, `github_pat_${"a".repeat(82)}`);
    writeFileSync(join(cwd, "new docs/.env.local"), "DEBUG=true");
    writeFileSync(join(cwd, "image"), "\0-----BEGIN " + "OPENSSH PRIVATE KEY-----");
    writeFileSync(join(cwd, "registry"), `npm_${"b".repeat(36)}`);
    writeFileSync(join(cwd, token), "empty");
    mkdirSync(join(cwd, "dist"));
    for (const path of ["new docs/tmp.log", "dist/index.js", "waveboard.json"])
      writeFileSync(join(cwd, path), "local");
    git("add", "-f", "new docs", "dist", "waveboard.json", "image", "registry", token);
    writeFileSync(doc, "clean working copy");
    writeFileSync(join(cwd, ".gitignore"), "");
    expect(auditIndex(cwd).sort()).toEqual([
      "[redacted]: credential in path",
      "dist/index.js: local file",
      "image: credential",
      "new docs/.env.local: local file",
      "new docs/guide.md: credential",
      "new docs/tmp.log: local file",
      "registry: credential",
      "waveboard.json: local file",
    ]);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("only one original changelog entry is exempt before its review date", () => {
  const entry = readFileSync(join(root, "CHANGELOG.md"), "utf8")
    .split("\n")
    .find((line) => line.includes("[650b343]"));
  if (!entry) throw new Error("Remove the obsolete changelog exception");
  expect(reviewChangelog(entry, "2027-03-28") !== entry).toBe(true);
  expect(reviewChangelog(`${entry} edited`, "2027-03-28")).toBe(`${entry} edited`);
  expect(reviewChangelog(`${entry}\n${entry}`, "2027-03-28")).toContain(entry);
  expect(() => reviewChangelog(entry, "2027-03-29")).toThrow("expired");
});

test("the docs image cannot override the tested context rules", () => {
  expect(
    Bun.spawnSync(["git", "ls-files", "--error-unmatch", "docker/docs/Dockerfile.dockerignore"], {
      cwd: root,
    }).exitCode,
  ).toBe(1);
  expect(readFileSync(join(root, "scripts/check-docs-image.sh"), "utf8")).toContain(
    'test ! -e "$tmp/source/docker/docs/Dockerfile.dockerignore"',
  );
});

test("the image index check runs where mise can resolve the pinned Bun", () => {
  const script = readFileSync(join(root, "scripts/check-docs-image.sh"), "utf8");
  const beforeBun = script.split("\nbun -e ")[0] ?? "";
  expect(beforeBun.match(/^cd .+$/gm)?.at(-1)).toBe('cd "$repo"');
  expect(script).toContain("const entries = Object.values(require(process.argv[1]).entries)");
});
