import { expect, test } from "bun:test";
import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { evidenceAllowed, publicCopyIssues } from "./public-copy";

const root = join(import.meta.dir, "..");

test("tracked text stays suitable for public distribution", async () => {
  const files = Bun.spawnSync(["git", "ls-files", "-z"], { cwd: root });
  expect(files.exitCode).toBe(0);
  const names = (process.env.KBUI_PRIVATE_NAMES ?? "").split("\n").filter(Boolean);
  const hits: string[] = [];
  for (const file of files.stdout.toString().split("\0").filter(Boolean)) {
    if ((await lstat(join(root, file))).isSymbolicLink()) continue;
    const bytes = await readFile(join(root, file));
    if (bytes.includes(0)) continue;
    let text = bytes.toString();
    // Preserve the original release note for the retired showcase.
    if (file === "CHANGELOG.md")
      text = text.replace(/control\x20room(?= showcase \(\[650b343\])/, "");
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
