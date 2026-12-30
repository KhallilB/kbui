import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildTokens, type TokenTree } from "../packages/tokens/src/build";
import rawTokens from "../packages/tokens/tokens.json";
import { compareTokenInventories, parseTokenInventory } from "./token-api";

const baseTree: TokenTree = {
  color: {
    bg: {
      $type: "color",
      $value: "#ffffff",
      $extensions: { "kb.dark": "#09090b" },
    },
    accent: {
      $type: "color",
      $value: "#ed5a24",
      $extensions: { "kb.dark": "#ff8457", "kb.forced": "Highlight" },
    },
    legacy: {
      $type: "color",
      $value: "#1d4ed8",
    },
  },
  space: {
    md: { $type: "dimension", $value: "1rem" },
  },
};

describe("token-api", () => {
  test("parses shipped tokens.json into a complete variable inventory", () => {
    const inventory = parseTokenInventory(rawTokens as TokenTree);
    const { css } = buildTokens(rawTokens as TokenTree);
    const published = new Set(css.match(/--kb-[\w-]+(?=:)/g));
    expect(new Set(inventory.keys())).toEqual(published);
    expect(inventory.get("--kb-color-bg")).toMatchObject({
      id: "color.bg",
      varName: "--kb-color-bg",
      type: "color",
    });
  });

  test("reports additions and default-value changes as non-breaking", () => {
    const candidate: TokenTree = {
      ...baseTree,
      color: {
        ...baseTree.color,
        bg: {
          $type: "color",
          $value: "#fafafa",
          $extensions: { "kb.dark": "#09090b" },
        },
        info: {
          $type: "color",
          $value: "#2563eb",
        },
      },
    };

    const diff = compareTokenInventories(baseTree, candidate);
    expect(diff.added).toEqual(["--kb-color-info"]);
    expect(diff.removed).toEqual([]);
    expect(diff.renamed).toEqual([]);
    expect(diff.typeChanged).toEqual([]);
    expect(diff.defaultChanged).toEqual([
      {
        varName: "--kb-color-bg",
        changedModes: ["light"],
      },
    ]);
    expect(diff.hasBreakingChanges).toBe(false);
    expect(diff.compatible).toBe(true);
  });

  test("detects removals, renames, and type changes as breaking unless authorized by breaking commit", () => {
    const candidate: TokenTree = {
      color: {
        bg: {
          $type: "color",
          $value: "#ffffff",
          $extensions: { "kb.dark": "#09090b" },
        },
        brandRenamed: {
          $type: "color",
          $value: "#1d4ed8",
        },
      },
      space: {
        md: { $type: "string", $value: "1rem" },
      },
    };

    const unauthorized = compareTokenInventories(baseTree, candidate, {
      commitMessages: ["feat(tokens): adjust token names"],
    });
    expect(unauthorized.removed).toEqual(["--kb-color-accent"]);
    expect(unauthorized.renamed).toEqual([
      {
        from: "--kb-color-legacy",
        to: "--kb-color-brandRenamed",
        type: "color",
      },
    ]);
    expect(unauthorized.typeChanged).toEqual([
      {
        varName: "--kb-space-md",
        fromType: "dimension",
        toType: "string",
      },
    ]);
    expect(unauthorized.hasBreakingChanges).toBe(true);
    expect(unauthorized.intentionalBreakingAuthorized).toBe(false);
    expect(unauthorized.compatible).toBe(false);

    const authorizedByBang = compareTokenInventories(baseTree, candidate, {
      commitMessages: ["feat(tokens)!: rename legacy color and remove accent"],
    });
    expect(authorizedByBang.hasBreakingChanges).toBe(true);
    expect(authorizedByBang.intentionalBreakingAuthorized).toBe(true);
    expect(authorizedByBang.compatible).toBe(true);

    const authorizedByFooter = compareTokenInventories(baseTree, candidate, {
      commitMessages: [
        "feat(tokens): update token inventory\n\nBREAKING CHANGE: removed `--kb-color-accent`.",
      ],
    });
    expect(authorizedByFooter.intentionalBreakingAuthorized).toBe(true);
    expect(authorizedByFooter.compatible).toBe(true);
  });
});

test.each([
  { args: [], diagnostic: "--base" },
  { args: [], diagnostic: "--base", ci: "1" },
  { args: ["--base"], diagnostic: "--base" },
  { args: ["--base", "missing-ref"], diagnostic: "missing-ref" },
  { args: ["--base", "HEAD"], diagnostic: "HEAD" },
])("CI rejects unusable token baseline $args", ({ args, diagnostic, ci }) => {
  const result = Bun.spawnSync([process.execPath, join(import.meta.dir, "token-api.ts"), ...args], {
    env: { ...process.env, CI: ci ?? "true" },
  });
  expect(result.exitCode).toBe(1);
  expect(result.stderr.toString()).toContain(diagnostic);
});

test("CI checks token history and requires a breaking marker in range", () => {
  const cwd = mkdtempSync(join(tmpdir(), "kbui-token-api-"));
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
  );
  try {
    mkdirSync(join(cwd, "scripts"));
    copyFileSync(join(import.meta.dir, "token-api.ts"), join(cwd, "scripts/token-api.ts"));
    execFileSync("git", ["init", "-q", "-b", "main"], { cwd, env });
    const revision = (message: string, data: string, file = "packages/tokens/tokens.json") =>
      `commit refs/heads/main
committer Fixture <fixture@example.org> 1000000000 +0000
data ${message.length}
${message}
M 100644 inline ${file}
data ${data.length}
${data}

`;
    execFileSync("git", ["fast-import", "--quiet"], {
      cwd,
      env,
      input:
        revision("before tokens", "initial", "README.md") +
        revision("broken", "{") +
        revision("feat!: add tokens", JSON.stringify(baseTree)) +
        revision("remove tokens", "{}") +
        revision("feat!: authorize removal", "{}"),
    });
    execFileSync("git", ["checkout", "-q", "HEAD", "--", "packages"], { cwd, env });
    mkdirSync(join(cwd, "packages/tokens/src"), { recursive: true });
    copyFileSync(
      join(import.meta.dir, "../packages/tokens/src/tree.ts"),
      join(cwd, "packages/tokens/src/tree.ts"),
    );
    const check = (base: string) =>
      Bun.spawnSync([process.execPath, "scripts/token-api.ts", "--base", base], {
        cwd,
        env: { ...env, CI: "true" },
      });
    const firstPublication = check("HEAD~4");
    expect(firstPublication.exitCode).toBe(1);
    expect(firstPublication.stderr.toString()).toContain("packages/tokens/tokens.json");
    const unchanged = check("HEAD~1");
    expect(unchanged.exitCode).toBe(0);
    expect(JSON.parse(unchanged.stdout.toString()).hasBreakingChanges).toBe(false);
    const authorized = check("HEAD~2");
    expect(authorized.exitCode).toBe(0);
    expect(JSON.parse(authorized.stdout.toString()).intentionalBreakingAuthorized).toBe(true);
    const malformed = check("HEAD~3");
    expect(malformed.exitCode).toBe(1);
    expect(malformed.stderr.toString()).toContain("JSON");
    execFileSync("git", ["checkout", "-q", "HEAD~1"], { cwd, env });
    const future = check("main");
    expect(future.exitCode).toBe(1);
    expect(future.stderr.toString()).toContain("ancestor");
    const denied = check("HEAD~1");
    expect(denied.exitCode).toBe(1);
    expect(JSON.parse(denied.stdout.toString()).removed).toContain("--kb-color-bg");
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}, 20_000);
