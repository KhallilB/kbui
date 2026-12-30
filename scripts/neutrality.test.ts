import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { lstat, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { reviewChangelog } from "./public-audit";
import { evidenceAllowed, publicCopyIssues } from "./public-copy";

const root = join(import.meta.dir, "..");

function trackedFiles(cwd: string) {
  const files = Bun.spawnSync(["git", "ls-files", "-z"], { cwd });
  if (files.exitCode !== 0) throw new Error(`git ls-files failed: ${files.stderr.toString()}`);
  const paths = files.stdout.toString().split("\0").filter(Boolean);
  for (const path of [
    "package.json",
    "packages/react/package.json",
    "scripts/neutrality.test.ts",
  ]) {
    if (!paths.includes(path)) throw new Error(`Missing tracked file: ${path}`);
  }
  return paths;
}

test("a failed Git listing cannot produce a clean scan", () => {
  const cwd = mkdtempSync(join(tmpdir(), "kbui-no-index-"));
  try {
    expect(() => trackedFiles(cwd)).toThrow("git ls-files failed");
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("tracked text stays suitable for public distribution", async () => {
  const files = trackedFiles(root);
  const names = (process.env.KBUI_PRIVATE_NAMES ?? "").split("\n").filter(Boolean);
  const hits: string[] = [];
  for (const file of files) {
    if ((await lstat(join(root, file))).isSymbolicLink()) continue;
    const bytes = await readFile(join(root, file));
    if (bytes.includes(0)) continue;
    let text = bytes.toString();
    if (file === "CHANGELOG.md") text = reviewChangelog(text);
    for (const issue of publicCopyIssues(text, names)) hits.push(`${file}: ${issue}`);
    if (file === "progress.json") {
      for (const entry of JSON.parse(text).entries) {
        for (const item of entry.evidence) {
          if ("url" in item && !evidenceAllowed(item.url)) hits.push("progress.json: evidence URL");
        }
      }
    }
  }
  expect(hits).toEqual([]);
});
