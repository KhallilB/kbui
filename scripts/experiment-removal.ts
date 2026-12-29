import { lstatSync, realpathSync } from "node:fs";
import { resolve, sep } from "node:path";

// Raw records bind both blob IDs, modes and paths, including all five companion changes.
const approved = "2edd5efd67bcb3790ee4bb6ca7f968f8b757fec0bdd8ce689e9c78422f56c717";

export function verifyRemoval(
  digest: string,
  expected: string,
  originals: Map<string, string>,
  read: (path: string) => string | undefined,
) {
  if (digest !== expected) throw new Error("Unapproved diff");
  if (!originals.size) throw new Error("Removal set is empty");
  for (const [path, blob] of originals) {
    if (read(path) !== blob) throw new Error("Missing or altered backup");
  }
}

function git(...args: string[]) {
  const result = Bun.spawnSync(["git", "--no-replace-objects", ...args]);
  if (result.exitCode !== 0) throw new Error("Git inspection failed");
  return result.stdout;
}

if (import.meta.main) {
  const [base, head, backup] = process.argv.slice(2);
  if (!base || !head || !backup || ![base, head].every((id) => /^[a-f0-9]{40}$/.test(id)))
    throw new Error(
      "Supply full base and head commit IDs and a private Storybook backup directory",
    );
  git("merge-base", "--is-ancestor", base, head);
  const raw = git(
    "diff",
    "--raw",
    "-O/dev/null",
    "--no-abbrev",
    "--no-renames",
    "--ignore-submodules=none",
    "-z",
    base,
    head,
    "--",
  );
  const digest = new Bun.CryptoHasher("sha256").update(raw).digest("hex");
  const originals = new Map<string, string>();
  const records = raw.toString().split("\0");
  for (let i = 0; i < records.length - 1; i += 2) {
    const meta = records[i] ?? "";
    const path = records[i + 1] ?? "";
    if (!meta.endsWith(" D")) continue;
    const blob = meta.split(" ")[2];
    if (!blob || !path.startsWith("apps/storybook/")) throw new Error("Unexpected deletion");
    originals.set(path.slice("apps/storybook/".length), blob);
  }
  if (originals.size !== 107) throw new Error("Expected 107 original files");
  const root = realpathSync(backup);
  const worktrees = git("worktree", "list", "--porcelain", "-z").toString().split("\0");
  for (const field of worktrees) {
    if (!field.startsWith("worktree ")) continue;
    const checkout = realpathSync(field.slice("worktree ".length));
    if (root === checkout || root.startsWith(checkout + sep))
      throw new Error("Use an external backup");
  }
  verifyRemoval(digest, approved, originals, (path) => {
    const file = resolve(root, path);
    if (realpathSync(file) !== file || !lstatSync(file).isFile()) return;
    return git("hash-object", "--no-filters", "--", file).toString().trim();
  });
  console.log(`Verified 107 backups and exact removal diff for ${base}..${head}`);
}
