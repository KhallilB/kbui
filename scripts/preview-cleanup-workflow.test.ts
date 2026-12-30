import { expect, test } from "bun:test";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

type Step = {
  id?: string;
  if?: string;
  uses?: string;
  run?: string;
  with?: { script?: string; ref?: string; "persist-credentials"?: boolean };
  env?: Record<string, string>;
};
type Workflow = {
  on: Record<string, { types?: string[] }>;
  jobs: Record<
    string,
    {
      if?: string;
      concurrency?: { group: string; "cancel-in-progress": boolean };
      permissions?: Record<string, string>;
      environment?: string;
      steps: Step[];
    }
  >;
};
const root = resolve(import.meta.dir, "..");
const readWorkflow = (name: string) =>
  Bun.YAML.parse(readFileSync(`${root}/.github/workflows/${name}.yml`, "utf8")) as Workflow;

test("preview sweep runs trusted main-branch code on a schedule, never on PR events", () => {
  const workflow = readWorkflow("sweep-previews");
  expect(Object.keys(workflow.on).sort()).toEqual(["schedule", "workflow_dispatch"]);
  const job = workflow.jobs.sweep;
  expect(job?.if).toBe("github.ref == 'refs/heads/main'");
  expect(job?.environment).toBe("kbui-preview");
  expect(job?.permissions).toEqual({
    contents: "read",
    deployments: "write",
    "pull-requests": "read",
  });
  const checkout = job?.steps.find((step) => step.uses === "actions/checkout@v4");
  expect(checkout?.with?.ref).toBe("refs/heads/main");
  expect(checkout?.with?.["persist-credentials"]).toBe(false);
  expect(JSON.stringify(job?.steps)).not.toMatch(/npm ci|bun install/);
  const sweep = job?.steps.find((step) => step.with?.script?.includes("sweepPreviews"));
  expect(sweep?.with?.script).toContain("/deployment/site/cleanup-preview.mjs");
  expect(sweep?.env?.CLOUDFLARE_API_TOKEN).toBe(`\${{ secrets.CLOUDFLARE_API_TOKEN }}`);
});

test("late CI only publishes while PR remains open", async () => {
  const steps = readWorkflow("ci").jobs.preview?.steps ?? [];
  const guard = steps.find((step) => step.id === "preview-state");
  expect(guard?.with?.script).toBeDefined();
  for (const [state, sha, expected] of [
    ["open", "head", true],
    ["closed", "head", false],
    ["open", "newer", false],
  ] as const) {
    const outputs: Record<string, unknown> = {};
    const github = { rest: { pulls: { get: async () => ({ data: { state, head: { sha } } }) } } };
    await new Function(
      "github",
      "context",
      "core",
      `return (async () => {${guard?.with?.script}})()`,
    )(
      github,
      {
        repo: { owner: "example", repo: "ui" },
        sha: "merge",
        payload: { number: 59, pull_request: { head: { sha: "head" } } },
      },
      {
        setOutput: (key: string, value: unknown) => {
          outputs[key] = value;
        },
      },
    );
    expect(outputs.open).toBe(expected);
  }
  const deploy = steps.findIndex((step) => step.env?.CLOUDFLARE_API_TOKEN);
  expect(deploy).toBeGreaterThan(0);
  expect(steps[deploy - 1]).toBe(guard);
  expect(steps[deploy]?.if).toBe("steps.preview-state.outputs.open == 'true'");
});

test("deployment test command discovers the cleanup suite in isolation", () => {
  const cwd = mkdtempSync(resolve(tmpdir(), "kbui-preview-"));
  try {
    for (const file of ["package.json", "cleanup-preview.mjs", "cleanup-preview.test.mjs"]) {
      copyFileSync(resolve(root, "deployment/site", file), resolve(cwd, file));
    }
    const result = Bun.spawnSync(["npm", "test", "--silent"], { cwd });
    expect(result.exitCode, result.stderr.toString() + result.stdout.toString()).toBe(0);
    expect(result.stdout.toString()).toMatch(/pass [1-9]/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
