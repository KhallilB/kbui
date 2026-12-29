import { createHash } from "node:crypto";

const credentials = [
  "-----BEGIN ([A-Z0-9]+ )*PRIVATE KEY-----",
  "github_pat_[A-Za-z0-9_]{20,}",
  "gh[pousr]_[A-Za-z0-9]{36}",
  "npm_[A-Za-z0-9]{36}",
].join("|");
const credentialPath = new RegExp(credentials);
const localOutputs = [
  "*.log",
  "*.tsbuildinfo",
  ".DS_Store",
  "node_modules/",
  "dist/",
  "dist-experiments/",
  "storybook-static/",
  "coverage/",
  ".playwright/",
  "playwright-report/",
  "test-results/",
  "CLAUDE.local.md",
  "/lefthook-local.yml",
  "/waveboard.json",
  "/deployment/site/public/",
  "/deployment/site/.cloudflare/",
  "/docker/docs/Dockerfile.dockerignore",
];
const localFile =
  /(^|\/)(\.env[^/]*|\.internal|\.claude|\.codex|\.agents|\.waveboard|\.infigraph|AGENTS\.md|CLAUDE\.md)(\/|$)/i;

export function auditIndex(root: string): string[] {
  const paths = (args: string[], noMatch = false) => {
    const result = Bun.spawnSync(["git", ...args], {
      cwd: root,
      env: { ...process.env, LC_ALL: "C" },
    });
    if (noMatch && result.exitCode === 1) return [];
    if (result.exitCode !== 0) throw new Error("Git index scan failed");
    return result.stdout.toString().split("\0").filter(Boolean);
  };
  const issues: string[] = [];
  const ignored = new Set(
    paths(["ls-files", "-ciz", ...localOutputs.map((rule) => `--exclude=${rule}`)]),
  );
  for (const record of paths(["ls-files", "-s", "-z"])) {
    const file = record.slice(record.indexOf("\t") + 1);
    if (credentialPath.test(file)) {
      issues.push("[redacted]: credential in path");
      continue;
    }
    if (!record.startsWith("100")) issues.push(`${file}: unsupported index entry`);
    if (ignored.has(file) || localFile.test(file)) issues.push(`${file}: local file`);
  }
  for (const file of paths(["grep", "--cached", "-alzE", "-e", credentials, "--"], true))
    if (!credentialPath.test(file)) issues.push(`${file}: credential`);
  return issues;
}

const retiredShowcase = {
  owner: "kbui maintainers",
  reason: "Preserve the original release note for the retired showcase in 650b343",
  expires: "2027-03-29",
  sha256: "2a901b35de5eeed36163aa9ea0341580e174a4f995b89ef936f1415ab0855d01",
};

export function reviewChangelog(text: string, today = new Date().toISOString().slice(0, 10)) {
  if (today >= retiredShowcase.expires)
    throw new Error(`CHANGELOG.md: exception expired (${retiredShowcase.owner})`);
  return text.replace(/^.*\[650b343\].*$/m, (line) =>
    createHash("sha256").update(line).digest("hex") === retiredShowcase.sha256
      ? line.replace(/control\x20room/, "")
      : line,
  );
}
