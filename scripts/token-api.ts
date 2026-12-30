import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { flatten, type TokenTree, varName } from "../packages/tokens/src/tree";

export type TokenInventoryEntry = {
  id: string;
  varName: string;
  type: string;
  light: string;
  dark: string | null;
  forced: string | null;
};

export type TokenApiDiff = {
  added: string[];
  removed: string[];
  renamed: Array<{ from: string; to: string; type: string }>;
  typeChanged: Array<{ varName: string; fromType: string; toType: string }>;
  defaultChanged: Array<{
    varName: string;
    changedModes: Array<"light" | "dark" | "forced">;
  }>;
  hasBreakingChanges: boolean;
  intentionalBreakingAuthorized: boolean;
  compatible: boolean;
};

export function parseTokenInventory(tree: TokenTree): Map<string, TokenInventoryEntry> {
  const out = new Map<string, TokenInventoryEntry>();
  for (const { id, path, token } of flatten(tree)) {
    const name = varName(path);
    out.set(name, {
      id,
      varName: name,
      type: token.$type,
      light: token.$value,
      dark: token.$extensions?.["kb.dark"] ?? null,
      forced: token.$extensions?.["kb.forced"] ?? null,
    });
  }
  return out;
}

function signatureOf(entry: TokenInventoryEntry): string {
  return JSON.stringify([entry.type, entry.light, entry.dark, entry.forced]);
}

function hasBreakingCommitMarker(messages: string[]): boolean {
  return messages.some(
    (msg) => /^[a-z]+(?:\([^)]+\))?!:/m.test(msg) || /^BREAKING[ -]CHANGE:/m.test(msg),
  );
}

export function compareTokenInventories(
  baseTree: TokenTree,
  headTree: TokenTree,
  options?: { commitMessages?: string[] },
): TokenApiDiff {
  const baseMap = parseTokenInventory(baseTree);
  const headMap = parseTokenInventory(headTree);

  const rawRemoved: TokenInventoryEntry[] = [];
  const rawAdded: TokenInventoryEntry[] = [];
  const typeChanged: TokenApiDiff["typeChanged"] = [];
  const defaultChanged: TokenApiDiff["defaultChanged"] = [];

  for (const [varName, baseEntry] of baseMap) {
    const headEntry = headMap.get(varName);
    if (!headEntry) {
      rawRemoved.push(baseEntry);
      continue;
    }
    if (baseEntry.type !== headEntry.type) {
      typeChanged.push({
        varName,
        fromType: baseEntry.type,
        toType: headEntry.type,
      });
    }
    const changedModes: Array<"light" | "dark" | "forced"> = [];
    if (baseEntry.light !== headEntry.light) changedModes.push("light");
    if (baseEntry.dark !== headEntry.dark) changedModes.push("dark");
    if (baseEntry.forced !== headEntry.forced) changedModes.push("forced");
    if (changedModes.length > 0) {
      defaultChanged.push({ varName, changedModes });
    }
  }

  for (const [varName, headEntry] of headMap) {
    if (!baseMap.has(varName)) {
      rawAdded.push(headEntry);
    }
  }

  rawRemoved.sort((a, b) => a.varName.localeCompare(b.varName));
  rawAdded.sort((a, b) => a.varName.localeCompare(b.varName));

  const matchedAdded = new Set<string>();
  const renamed: TokenApiDiff["renamed"] = [];
  const removed: string[] = [];

  for (const rem of rawRemoved) {
    const sig = signatureOf(rem);
    const match = rawAdded.find(
      (add) => !matchedAdded.has(add.varName) && signatureOf(add) === sig,
    );
    if (match) {
      matchedAdded.add(match.varName);
      renamed.push({
        from: rem.varName,
        to: match.varName,
        type: rem.type,
      });
    } else {
      removed.push(rem.varName);
    }
  }

  const added = rawAdded.filter((add) => !matchedAdded.has(add.varName)).map((add) => add.varName);

  typeChanged.sort((a, b) => a.varName.localeCompare(b.varName));
  defaultChanged.sort((a, b) => a.varName.localeCompare(b.varName));

  const hasBreakingChanges = removed.length > 0 || renamed.length > 0 || typeChanged.length > 0;
  const intentionalBreakingAuthorized = hasBreakingCommitMarker(options?.commitMessages ?? []);

  return {
    added,
    removed,
    renamed,
    typeChanged,
    defaultChanged,
    hasBreakingChanges,
    intentionalBreakingAuthorized,
    compatible: !hasBreakingChanges || intentionalBreakingAuthorized,
  };
}

if (import.meta.main) {
  const root = resolve(import.meta.dir, "..");
  const baseIdx = process.argv.indexOf("--base");
  const ci = process.env.CI === "true" || process.env.CI === "1";
  const baseRef = baseIdx >= 0 ? process.argv[baseIdx + 1] : ci ? undefined : "HEAD";
  if (!baseRef?.trim()) throw new Error("Token comparison requires --base <ref>");

  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
  const base = git("rev-parse", "--verify", "--end-of-options", `${baseRef}^{commit}`).trim();
  if (ci && base === git("rev-parse", "HEAD").trim()) {
    throw new Error(`Token baseline ${baseRef} resolves to HEAD. Choose a prior commit.`);
  }
  if (ci && git("merge-base", base, "HEAD").trim() !== base) {
    throw new Error(`Token baseline ${baseRef} must be an ancestor of HEAD.`);
  }
  const file = "packages/tokens/tokens.json";
  const headTree = JSON.parse(await readFile(join(root, file), "utf8")) as TokenTree;
  const baseTree = JSON.parse(git("show", `${base}:${file}`)) as TokenTree;
  const commitMessages = git("log", "--format=%B%x00", `${base}..HEAD`)
    .split("\0")
    .map((s) => s.trim())
    .filter(Boolean);

  const diff = compareTokenInventories(baseTree, headTree, { commitMessages });
  console.log(JSON.stringify(diff, null, 2));
  if (!diff.compatible) {
    process.exit(1);
  }
}
