import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { posix, resolve } from "node:path";

type Workflow = {
  concurrency?:
    | string
    | { group: string; "cancel-in-progress"?: boolean | string; queue?: "single" | "max" };
  on: {
    push?: { branches?: string[]; paths?: string[] };
    pull_request?: unknown;
    workflow_dispatch?: null | {
      inputs: Record<
        string,
        { description: string; required?: boolean; type: string; default?: unknown }
      >;
    };
  };
  jobs: Record<
    string,
    {
      name?: string;
      "runs-on"?: string;
      strategy?: {
        "fail-fast": boolean;
        matrix: { include?: { suite: string; name: string; shard?: string }[]; os?: string[] };
      };
      container?: { image: string };
      if?: string;
      needs?: string | string[];
      permissions?: Record<string, string>;
      outputs?: Record<string, string>;
      env?: Record<string, string>;
      environment?: { name: string; url?: string };
      concurrency?: { group: string; "cancel-in-progress": boolean };
      steps: {
        id?: string;
        name?: string;
        if?: string;
        run?: string;
        uses?: string;
        with?: Record<string, unknown>;
        env?: Record<string, string>;
      }[];
    }
  >;
};

const root = resolve(import.meta.dir, "..");
const workflow = (name: string) =>
  Bun.YAML.parse(readFileSync(`${root}/.github/workflows/${name}.yml`, "utf8")) as Workflow;
const job = (name: string, key: string) => {
  const found = workflow(name).jobs[key];
  if (!found) throw new Error(`Missing ${name}/${key} job`);
  return found;
};

test("CI compiles examples in the configured Storybook workspace", () => {
  const manifest = JSON.parse(readFileSync(`${root}/apps/storybook/package.json`, "utf8"));
  const examples = job("ci", "check").steps.find((step) => step.name === "Check examples");
  expect(examples?.run).toBe(`bun run --filter ${manifest.name} verify:code`);
});

test("Linux browser jobs use the image matching the pinned client", () => {
  const manifest = JSON.parse(readFileSync(`${root}/apps/storybook/package.json`, "utf8"));
  expect(manifest.devDependencies.playwright).toBe("1.64.1");
  for (const [name, key] of [
    ["ci", "browser-tests"],
    ["ci", "browser-built"],
    ["release", "assets"],
  ] as const) {
    expect(job(name, key).container?.image).toBe("mcr.microsoft.com/playwright:v1.64.1-noble");
  }
});

test("CI never downloads browsers or their system packages", () => {
  for (const name of ["ci", "release"]) {
    expect(readFileSync(`${root}/.github/workflows/${name}.yml`, "utf8")).not.toMatch(
      /(?:bunx|npx) playwright install/,
    );
  }
});

test("container installs trust only their checkout after tool setup", () => {
  for (const [name, key] of [
    ["ci", "browser-tests"],
    ["ci", "browser-built"],
    ["release", "assets"],
  ] as const) {
    const steps = job(name, key).steps;
    const trust = steps.findIndex(
      (step) => step.run === 'git config --global --add safe.directory "$GITHUB_WORKSPACE"',
    );
    const install = steps.findIndex((step) => step.run === "bun install --frozen-lockfile");
    expect(trust).toBeGreaterThanOrEqual(0);
    expect(trust).toBeLessThan(install);
    const setup = steps.findIndex((step) => step.run?.startsWith("npm install --global "));
    expect(setup).toBeGreaterThanOrEqual(0);
    expect(setup).toBeLessThan(install);
    expect(steps[setup]?.run).toContain("require('./package.json').packageManager");
    expect(steps.some((step) => step.uses === "oven-sh/setup-bun@v2")).toBe(false);
    expect(
      steps.some(
        (step) =>
          step.uses?.startsWith("jdx/mise-action") || step.uses?.startsWith("actions/setup-node"),
      ),
    ).toBe(false);
  }
});

test("ordinary checks stay browser-free and browser job follows changed-file scope", () => {
  const jobs = workflow("ci").jobs;
  expect(job("ci", "check").container).toBeUndefined();
  expect(JSON.stringify(job("ci", "check").steps)).not.toContain("test:stories");
  for (const key of ["browser-tests", "browser-built"])
    expect(jobs[key]?.if).toBe("needs.scope.outputs.browser == 'true'");
  expect(JSON.stringify(job("ci", "scope").steps)).toContain("scripts/ci-scope.ts");
  expect(JSON.stringify(job("ci", "check").steps)).not.toContain("scripts/ci-scope.ts");
  expect(job("ci", "check").needs).toEqual(["scope"]);
  for (const step of job("ci", "check").steps.filter((step) =>
    /Storybook|preview/.test(step.name ?? ""),
  ))
    expect(step.if).toContain("needs.scope.outputs.browser != 'true'");
});

test("browser jobs start beside code checks instead of after them", () => {
  const scope = job("ci", "scope");
  expect(scope.name).toBe("Check: scope");
  expect(scope.container).toBeUndefined();
  expect(scope.outputs?.browser).toBe(`\${{ steps.scope.outputs.browser }}`);
  expect(JSON.stringify(scope.steps)).not.toMatch(/bun run (build|lint|typecheck|test)/);
});

test("independent browser suites and built-site checks run on separate standard runners", () => {
  const jobs = workflow("ci").jobs;
  for (const key of ["browser-tests", "browser-built"]) {
    expect(jobs[key]?.needs).toEqual(["scope"]);
    expect(jobs[key]?.["runs-on"]).toBe("ubuntu-latest");
  }
  const suites = job("ci", "browser-tests");
  expect(suites.strategy?.["fail-fast"]).toBe(false);
  expect(suites.strategy?.matrix.include).toEqual([
    { suite: "stories-default", shard: "1/2", name: "Test: stories 1/2" },
    { suite: "stories-default", shard: "2/2", name: "Test: stories 2/2" },
    { suite: "stories-reduced-motion", name: "Test: stories (reduced motion)" },
    { suite: "overlays", name: "Test: overlays" },
    { suite: "themes", shard: "1/2", name: "Test: themes 1/2" },
    { suite: "themes", shard: "2/2", name: "Test: themes 2/2" },
    { suite: "responsive-desktop", name: "Test: layouts (desktop)" },
    { suite: "responsive-mobile", name: "Test: layouts (mobile)" },
    { suite: "built-docs", shard: "1/2", name: "Test: docs 1/2" },
    { suite: "built-docs", shard: "2/2", name: "Test: docs 2/2" },
    { suite: "built-journeys", shard: "1/3", name: "Test: journeys 1/3" },
    { suite: "built-journeys", shard: "2/3", name: "Test: journeys 2/3" },
    { suite: "built-journeys", shard: "3/3", name: "Test: journeys 3/3" },
  ]);
  const run = suites.steps.find(
    (step) => step.run === `bun run validate:site \${{ matrix.suite }}`,
  );
  expect(run?.env).toEqual({ SITE_SHARD: `\${{ matrix.shard }}` });
  expect(job("ci", "browser-built").name).toBe("Test: site");
  expect(suites.steps.some((step) => step.uses?.includes("upload-artifact"))).toBe(false);
  expect(jobs.browser?.name).toBe("Gate: validation");
  expect(jobs.browser?.needs).toEqual(["scope", "check", "browser-tests", "browser-built"]);
  expect(jobs.browser?.if).toBe("always()");
});

for (const [spec, project, shard] of [
  ["component-docs", "chromium", "2/2"],
  ["release", "chromium-short-mobile", "3/3"],
] as const) {
  test(`Playwright assigns ${spec} tests to shard ${shard}`, () => {
    const result = Bun.spawnSync(
      [
        "./node_modules/.bin/playwright",
        "test",
        `${spec}.spec.ts`,
        "--list",
        `--project=${project}`,
        `--shard=${shard}`,
      ],
      { cwd: `${root}/apps/storybook` },
    );
    expect(result.exitCode, result.stderr.toString()).toBe(0);
    expect(result.stdout.toString()).toContain(`${spec}.spec.ts:`);
  }, 30000);
}

test("final validation accepts only complete results for the selected scope", () => {
  const gate = job("ci", "browser").steps.find((step) => step.run);
  if (!gate?.run) throw new Error("Missing validation gate command");
  const command = gate.run;
  const run = (overrides: Record<string, string>) =>
    Bun.spawnSync(["bash", "-e", "-c", command], {
      env: {
        SCOPE_RESULT: "success",
        CHECK_RESULT: "success",
        BROWSER: "true",
        SUITES_RESULT: "success",
        BUILT_RESULT: "success",
        ...overrides,
      },
    }).exitCode;
  const docs = { BROWSER: "false", SUITES_RESULT: "skipped", BUILT_RESULT: "skipped" };
  expect(run({})).toBe(0);
  expect(run(docs)).toBe(0);
  for (const field of ["SCOPE_RESULT", "CHECK_RESULT", "SUITES_RESULT", "BUILT_RESULT"]) {
    for (const state of ["failure", "skipped", "cancelled", ""]) {
      expect(run({ [field]: state }), `${field}=${state}`).not.toBe(0);
    }
  }
  for (const invalid of [
    { BROWSER: "" },
    { BROWSER: "false" },
    { ...docs, BROWSER: "unknown" },
    { ...docs, SCOPE_RESULT: "failure" },
    { ...docs, CHECK_RESULT: "skipped" },
    { ...docs, SUITES_RESULT: "failure" },
    { ...docs, BUILT_RESULT: "cancelled" },
  ])
    expect(run(invalid)).not.toBe(0);
  expect(gate.env).toEqual({
    SCOPE_RESULT: `\${{ needs.scope.result }}`,
    BROWSER: `\${{ needs.scope.outputs.browser }}`,
    CHECK_RESULT: `\${{ needs.check.result }}`,
    SUITES_RESULT: `\${{ needs.browser-tests.result }}`,
    BUILT_RESULT: `\${{ needs.browser-built.result }}`,
  });
});

test("ordinary gate exposes named build and validation steps without losing checks", () => {
  const tokens = job("ci", "check").steps.find((step) => step.run?.includes("check:tokens"));
  expect(tokens?.if).toBe("github.event_name == 'pull_request'");
  expect(tokens?.env?.BASELINE).toBe(`\${{ github.event.pull_request.base.sha }}`);
  expect(
    job("ci", "check")
      .steps.filter((step) => step.run?.startsWith("bun run "))
      .map((step) => ({ name: step.name, run: step.run })),
  ).toEqual([
    { name: "Build packages", run: "bun run build" },
    { name: "Lint", run: "bun run lint" },
    { name: "Typecheck", run: "bun run typecheck" },
    { name: "Check token compatibility", run: 'bun run check:tokens --base "$BASELINE"' },
    { name: "Check examples", run: "bun run --filter @kb.ui/storybook verify:code" },
    { name: "Run tests", run: "bun run test" },
    { name: "Check packages and consumers", run: "bun run test:artifacts" },
    {
      name: "Build Storybook",
      run: "bun run --cwd apps/storybook build-storybook --output-dir dist/storybook",
    },
  ]);
});

test("PR consumer validation uses the local check without npm publishing", () => {
  const manifest = JSON.parse(readFileSync(`${root}/package.json`, "utf8"));
  expect(manifest.scripts["test:consumer"]).toBe("bun scripts/check-consumer.ts");
  expect(manifest.scripts.check).toEndWith("&& bun run test:artifacts");
  expect(JSON.stringify(workflow("ci").jobs)).not.toMatch(/\bnpm publish\b/);
  expect(workflow("release").on.push?.branches).toEqual(["main"]);
  expect(workflow("release").on.pull_request).toBeUndefined();
});

test("one CI workflow owns validation and production publishing", () => {
  expect(existsSync(`${root}/.github/workflows/deploy-site.yml`)).toBe(false);
  const ci = workflow("ci");
  expect(ci.on.push?.branches).toEqual(["main"]);
  expect(ci.on).toHaveProperty("workflow_dispatch");
  const ciConcurrency = typeof ci.concurrency === "string" ? undefined : ci.concurrency;
  expect(ciConcurrency?.group).toBe(`ci-\${{ github.ref }}`);
  const cancel = ciConcurrency?.["cancel-in-progress"];
  if (typeof cancel !== "string") throw new Error("Missing conditional CI cancellation");
  const cancels = new Function("github", `return (${cancel.replace(/\$\{\{|\}\}/g, "")});`);
  expect(cancels({ ref: "refs/heads/main" })).toBe(false);
  expect(cancels({ ref: "refs/pull/12/merge" })).toBe(true);
});

test("main and manual runs validate fully while PR prose keeps scoped checks", () => {
  const scope = job("ci", "scope").steps.find((step) => step.id === "scope");
  if (!scope?.run) throw new Error("Missing CI scope command");
  const cases = [
    ["push", "refs/heads/main", "HEAD", "HEAD", "true"],
    ["workflow_dispatch", "refs/heads/main", "", "HEAD", "true"],
    ["workflow_dispatch", "refs/heads/topic", "", "HEAD", "true"],
    ["pull_request", "refs/pull/12/merge", "HEAD", "HEAD", "false"],
    ["pull_request", "refs/pull/12/merge", "0".repeat(40), "HEAD", "true"],
  ] as const;
  const directory = mkdtempSync(resolve(tmpdir(), "kbui-ci-scope-"));
  try {
    for (const [index, [event, ref, base, head, expected]] of cases.entries()) {
      const output = resolve(directory, String(index));
      const result = Bun.spawnSync(["bash", "-e", "-c", scope.run], {
        cwd: root,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: event,
          GITHUB_REF: ref,
          GITHUB_OUTPUT: output,
          BASE_SHA: base,
          HEAD_SHA: head,
        },
      });
      expect(result.exitCode, `${event}/${ref}: ${result.stderr}`).toBe(0);
      expect(readFileSync(output, "utf8")).toBe(`browser=${expected}\n`);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("production rejects untrusted events and every unsuccessful prerequisite", () => {
  const production = job("ci", "production");
  expect(production.needs).toEqual(["check", "browser", "browser-built"]);
  const permits = new Function("github", "needs", `return (${production.if});`);
  const states = ["success", "failure", "skipped", "cancelled"];
  for (const event of ["push", "workflow_dispatch", "pull_request", "pull_request_target"]) {
    for (const ref of ["refs/heads/main", "refs/heads/topic", "refs/pull/12/merge"]) {
      for (const check of states) {
        for (const browser of states) {
          for (const built of states) {
            expect(
              permits(
                { event_name: event, ref },
                {
                  check: { result: check },
                  browser: { result: browser },
                  "browser-built": { result: built },
                },
              ),
            ).toBe(
              ["push", "workflow_dispatch"].includes(event) &&
                ref === "refs/heads/main" &&
                [check, browser, built].every((state) => state === "success"),
            );
          }
        }
      }
    }
  }
  expect(production.environment).toEqual({ name: "kbui-production", url: "https://kbui.kcb.pro/" });
  expect(production.concurrency).toEqual({
    group: `kbui-site-\${{ github.ref }}`,
    "cancel-in-progress": false,
  });
  const publish = production.steps.find((step) => step.name === "Deploy the tested artifact");
  if (!publish?.run) throw new Error("Missing production publish command");
  expect(publish.run).toContain(
    `npm run deploy --prefix deployment/site -- --message "Site \${{ github.sha }}"`,
  );
  expect(production.steps.filter((step) => step.env?.CLOUDFLARE_API_TOKEN)).toEqual([publish]);
  expect(production.steps.some((step) => step.run?.includes("bun run"))).toBe(false);
  const verification = production.steps.findIndex((step) =>
    step.run?.includes("node scripts/verify-production.ts https://kbui.kcb.pro/setup/"),
  );
  expect(verification).toBeGreaterThan(production.steps.indexOf(publish));
});

test("production stops before publishing if the live main revision is stale or unavailable", async () => {
  const steps = job("ci", "production").steps;
  const publish = steps.findIndex((step) => step.name === "Deploy the tested artifact");
  const guard = steps[publish - 1];
  const context = { repo: { owner: "example", repo: "ui" }, sha: "a".repeat(40) };
  const check = new Function(
    "github",
    "context",
    `return (async () => {${guard?.with?.script ?? ""}})()`,
  );
  const run = (sha?: string) => {
    const getRef = async (args: unknown) => {
      expect(args).toEqual({ ...context.repo, ref: "heads/main" });
      if (sha === undefined) throw new Error("unavailable");
      return { data: { object: { sha } } };
    };
    return check({ rest: { git: { getRef } } }, context);
  };
  await run(context.sha);
  for (const sha of ["b".repeat(40), "", undefined]) await expect(run(sha)).rejects.toThrow();
  expect(guard?.uses).toBe("actions/github-script@v7");
  expect(guard?.if).toBeUndefined();
});

test("production consumes only the same-run validated immutable artifact", () => {
  const built = job("ci", "browser-built");
  const upload = built.steps.find((step) => step.id === "production_artifact");
  if (!upload) throw new Error("Missing production artifact upload");
  expect(upload?.uses).toBe("actions/upload-artifact@v4");
  expect(upload?.if).toBe("github.ref == 'refs/heads/main'");
  expect(upload?.with).toEqual({
    name: `kbui-site-\${{ github.sha }}-\${{ github.run_attempt }}`,
    path: "deployment/site/.cloudflare/output/",
    "include-hidden-files": true,
    "if-no-files-found": "error",
    "retention-days": 14,
  });
  const validation = built.steps.findIndex(
    (step) => step.run === "bun run validate:site built-site",
  );
  expect(validation).toBeGreaterThanOrEqual(0);
  expect(validation).toBeLessThan(built.steps.indexOf(upload));
  expect(built.outputs?.production_artifact_id).toBe(
    `\${{ steps.production_artifact.outputs.artifact-id }}`,
  );
  const production = job("ci", "production");
  const download = production.steps.find((step) => step.uses === "actions/download-artifact@v4");
  expect(download?.with).toEqual({
    "artifact-ids": `\${{ needs.browser-built.outputs.production_artifact_id }}`,
    "merge-multiple": true,
    path: "deployment/site/.cloudflare/output/",
  });
  const guard = production.steps.find((step) => step.name === "Require validated artifact");
  if (!guard?.run) throw new Error("Missing artifact guard");
  expect(guard.env?.ARTIFACT_ID).toBe(`\${{ needs.browser-built.outputs.production_artifact_id }}`);
  for (const id of ["", "12345"]) {
    const result = Bun.spawnSync(["bash", "-e", "-c", guard.run], {
      env: { ...process.env, ARTIFACT_ID: id },
    });
    expect(result.exitCode === 0).toBe(id !== "");
  }
});

test("PR browser validation retains staged WebKit journeys and deployment dry-run", () => {
  const steps = JSON.stringify(job("ci", "browser-built").steps);
  expect(steps).toContain("bun run validate:site built-site");
  const legs = job("ci", "browser-tests").strategy?.matrix.include ?? [];
  // A missing shard silently drops part of the spec.
  for (const suite of ["stories-default", "themes", "built-docs", "built-journeys"]) {
    const shards = legs.filter((leg) => leg.suite === suite).map((leg) => leg.shard);
    expect(shards.length).toBeGreaterThan(1);
    expect(shards).toEqual(shards.map((_, index) => `${index + 1}/${shards.length}`));
  }
  const validation = readFileSync(`${root}/scripts/validate-site.sh`, "utf8");
  for (const command of [
    "npm test --prefix deployment/site",
    // Only dark-theme pass over component stories.
    "test:themes",
    "bun scripts/site-stage.ts",
    "verify:release",
    "test:themes",
    "npm run build --prefix deployment/site",
    "npm run check --prefix deployment/site",
  ])
    expect(validation).toContain(command);
  expect(steps).not.toContain("CLOUDFLARE_API_TOKEN");
  const manifest = JSON.parse(readFileSync(`${root}/deployment/site/package.json`, "utf8"));
  expect(manifest.scripts.check).toContain("--dry-run");
});

test("release publishing uses host tools after container validation", () => {
  const jobs = workflow("release").jobs;
  expect(JSON.stringify(job("release", "assets").steps)).not.toMatch(
    /\b(?:jq|gh release upload)\b/,
  );
  expect(jobs.upload?.container).toBeUndefined();
  expect(jobs.upload?.needs).toEqual(["release-please", "assets"]);
  expect(JSON.stringify(jobs.upload?.steps)).toContain("gh release upload");
  expect(JSON.stringify(jobs.upload?.steps)).toContain("$GITHUB_REPOSITORY");
  expect(job("release", "install").needs).toEqual(["release-please", "upload"]);
});

test("release notes clean npm mentions before assets run without changing real contributors", () => {
  const release = job("release", "release-please");
  const cleanup = release.steps.find((step) => step.name === "Keep npm scopes out of contributors");
  expect(cleanup?.if).toBe("github.event_name == 'push'");
  expect(cleanup?.uses).toBe("actions/github-script@v7");
  expect(cleanup?.env?.RELEASES).toBe(`\${{ steps.resolve.outputs.created }}`);
  const script = String(cleanup?.with?.script);
  expect(script).toContain("/scripts/release-mentions.mjs");
  expect(script).toContain("cleanReleaseNotes(github, context.repo, release.tag_name)");
  expect(job("release", "assets").needs).toBe("release-please");
});

test("npm publish trusts GitHub OIDC only after Linux and Windows install the release", () => {
  const publish = job("release", "publish");
  expect(publish.needs).toEqual(["release-please", "install"]);
  expect(publish.if).toContain("needs.install.result == 'success'");
  expect(publish.permissions).toEqual({ contents: "read", "id-token": "write" });
  const steps = JSON.stringify(publish.steps);
  expect(steps).toContain("actions/download-artifact");
  expect(steps).toContain("npm publish");
  expect(steps).not.toMatch(/NPM_TOKEN|NODE_AUTH_TOKEN|secrets\./);
});

test("queued macOS runners check the same install without delaying npm publishing", () => {
  const install = job("release", "install");
  const macos = job("release", "install-macos");
  expect(install.strategy?.matrix.os).toEqual(["ubuntu-latest", "windows-latest"]);
  expect(macos["runs-on"]).toBe("macos-latest");
  expect(macos.needs).toEqual(install.needs);
  expect(macos.if).toBe(install.if);
  expect(macos.steps).toEqual(install.steps);
  const checkouts = install.steps.filter((step) => step.uses === "actions/checkout@v4");
  expect(checkouts[0]?.with?.ref).toBeUndefined();
  expect(checkouts[1]).toMatchObject({
    if: "github.event_name == 'workflow_dispatch'",
    with: { ref: `\${{ env.TAG }}`, path: `release-source` },
  });
  expect(macos.env).toEqual(install.env);
  expect(install.env).toMatchObject({
    TAG: `\${{ matrix.release.tag_name }}`,
    SOURCE: `\${{ github.event_name == 'workflow_dispatch' && 'release-source' || '.' }}`,
    URL: `\${{ github.server_url }}/\${{ github.repository }}/releases/download`,
  });
  const consumer = install.steps.find(
    (step) => step.run === 'bun scripts/check-consumer.ts --release "$TAG" "$URL" "$SOURCE"',
  );
  expect(consumer).toBeDefined();
  expect(consumer?.if).toBeUndefined();
  expect(JSON.stringify(job("release", "publish"))).not.toContain("install-macos");
});

const workflowRequire = (path: string) =>
  require(path.startsWith("node:") ? path : resolve(root, path));

test("manual publishing retries validate the tag and require a published release", async () => {
  expect(workflow("release").on.workflow_dispatch?.inputs.tag).toEqual({
    description: "Existing release tag (vX.Y.Z or <component>-vX.Y.Z)",
    required: true,
    type: "string",
  });
  const resolveStep = job("release", "release-please").steps.find(
    (step) => step.name === "Resolve release trains",
  );
  if (!resolveStep?.with?.script) throw new Error("Missing release train resolver");
  const pushOutputs: Record<string, string> = {};
  const resolveTrains = new Function(
    "github",
    "context",
    "core",
    "process",
    "require",
    `return (async () => { ${resolveStep.with.script} })();`,
  );
  const created = (version?: string) =>
    resolveTrains(
      {},
      {},
      {
        setOutput: (key: string, value: string) => {
          pushOutputs[key] = value;
        },
      },
      {
        env: {
          EVENT_NAME: "push",
          RELEASE_OUTPUTS: JSON.stringify({
            paths_released: '["."]',
            release_created: "true",
            tag_name: "v1.0.0",
            version,
          }),
        },
      },
      workflowRequire,
    );
  await expect(created()).rejects.toThrow("version");
  await created("1.0.0");
  expect(JSON.parse(pushOutputs.releases ?? "[]")).toEqual([
    { path: ".", tag_name: "v1.0.0", version: "1.0.0", is_root: true },
  ]);
  const outputs: Record<string, string> = {};
  const mockFs = () => ({
    readFileSync: () =>
      JSON.stringify({
        packages: {
          ".": {},
          "packages/chat-core": { component: "chat-core", "include-component-in-tag": true },
        },
      }),
  });
  const github = {
    rest: {
      repos: {
        getReleaseByTag: async ({ tag }: { tag: string }) => ({
          data: { tag_name: tag, draft: false },
        }),
      },
    },
  };
  await resolveTrains(
    github,
    { repo: { owner: "KhallilB", repo: "kbui" } },
    {
      setOutput: (key: string, value: string) => {
        outputs[key] = value;
      },
    },
    { env: { EVENT_NAME: "workflow_dispatch", RETRY_TAG: "v0.10.1" } },
    mockFs,
  );
  expect(outputs).toEqual({
    has_releases: "true",
    releases: JSON.stringify([
      { path: ".", tag_name: "v0.10.1", version: "0.10.1", is_root: true },
    ]),
  });
  await expect(
    resolveTrains(
      github,
      { repo: {} },
      {},
      { env: { EVENT_NAME: "workflow_dispatch", RETRY_TAG: "chat-core-v0.1.0" } },
      mockFs,
    ),
  ).rejects.toThrow("Chat publication is on hold");
  await expect(
    resolveTrains(
      github,
      { repo: {} },
      {},
      { env: { EVENT_NAME: "workflow_dispatch", RETRY_TAG: "main; echo unsafe" } },
      mockFs,
    ),
  ).rejects.toThrow("Expected release tag vX.Y.Z or <component>-vX.Y.Z");
  await expect(
    resolveTrains(
      { rest: { repos: { getReleaseByTag: async () => ({ data: { draft: true } }) } } },
      { repo: {} },
      {},
      { env: { EVENT_NAME: "workflow_dispatch", RETRY_TAG: "v0.10.1" } },
      mockFs,
    ),
  ).rejects.toThrow("Release is a draft");
  expect(job("release", "release-please").outputs?.releases).toBe(
    `\${{ steps.resolve.outputs.releases }}`,
  );
  for (const step of job("release", "release-please").steps.filter(
    (step) => step.uses === "googleapis/release-please-action@v4",
  ))
    expect(step.if).toBe("github.event_name == 'push'");
});

test("Chat packages stay out of the publish matrix without dropping a base release", async () => {
  const script = job("release", "release-please").steps.find(
    (step) => step.name === "Resolve release trains",
  )?.with?.script;
  if (!script) throw new Error("Missing resolver");
  const resolve = new Function("require", "core", "process", `return (async()=>{${script}})()`);
  for (const paths of [
    ["packages/chat"],
    ["packages/chat-core"],
    [".", "packages/chat", "packages/chat-core"],
  ]) {
    const outputs: Record<string, string> = {};
    const releases: Record<string, string> = { paths_released: JSON.stringify(paths) };
    for (const path of paths) {
      const prefix = path === "." ? "" : `${path}--`;
      releases[`${prefix}release_created`] = "true";
      releases[`${prefix}version`] = "0.1.0";
      releases[`${prefix}tag_name`] = `${path === "." ? "" : `${path.slice(9)}-`}v0.1.0`;
    }
    await resolve(
      workflowRequire,
      {
        setOutput: (key: string, value: string) => {
          outputs[key] = value;
        },
        warning: () => {},
      },
      { env: { EVENT_NAME: "push", RELEASE_OUTPUTS: JSON.stringify(releases) } },
    );
    expect(
      JSON.parse(outputs.releases ?? "").map((release: { path: string }) => release.path),
    ).toEqual(paths.includes(".") ? ["."] : []);
    expect(JSON.parse(outputs.created ?? "").map((r: { path: string }) => r.path)).toEqual(paths);
    expect(outputs.has_releases).toBe(String(paths.includes(".")));
  }
});

test("manual retries reuse uploaded bytes and never repack or replace release assets", async () => {
  const download = job("release", "assets").steps.find(
    (step) => step.name === "Reuse uploaded release tarballs",
  );
  expect(download?.if).toBe("github.event_name == 'workflow_dispatch'");
  if (!download?.with?.script) throw new Error("Missing tarball download");
  const files: Record<string, number[]> = {};
  const downloadAssets = new Function(
    "github",
    "context",
    "process",
    "require",
    "fetch",
    `return (async () => { ${download.with.script} })();`,
  );
  const github = {
    rest: {
      repos: {
        getReleaseByTag: async () => ({
          data: {
            assets: ["tokens", "css", "react"].map((name) => ({
              name: `kb.ui-${name}-0.10.1.tgz`,
              browser_download_url: `https://example.com/${name}`,
            })),
          },
        }),
      },
    },
  };
  function archive(name: string, version: string) {
    const dir = mkdtempSync(resolve(tmpdir(), "kbui-archive-"));
    try {
      mkdirSync(resolve(dir, "package"));
      writeFileSync(resolve(dir, "package/package.json"), JSON.stringify({ name, version }));
      return execFileSync("tar", ["-czf", "-", "package/package.json"], { cwd: dir });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  const originals: Record<string, number[]> = {};
  const retrieve = (override?: Buffer) =>
    downloadAssets(
      github,
      { repo: {} },
      { env: { TAG: "v0.10.1", VERSION: "0.10.1" } },
      (id: string) =>
        id === "node:fs"
          ? {
              mkdirSync: () => {},
              writeFileSync: (path: string, data: Uint8Array) => {
                files[path] = [...data];
              },
            }
          : require(id),
      async (url: string) => ({
        ok: true,
        arrayBuffer: async () => {
          const name = url.split("/").pop();
          const bytes = override ?? archive(`@kb.ui/${name}`, "0.10.1");
          originals[`release/kb.ui-${name}-0.10.1.tgz`] = [...bytes];
          return bytes;
        },
      }),
    );
  await expect(retrieve(archive("@kb.ui/react", "0.10.1"))).rejects.toThrow("identity");
  await expect(retrieve(archive("@kb.ui/tokens", "0.10.0"))).rejects.toThrow("identity");
  expect(files).toEqual({});
  await retrieve();
  expect(Object.keys(files)).toHaveLength(3);
  expect(files).toEqual(originals);
  await expect(
    downloadAssets(
      { rest: { repos: { getReleaseByTag: async () => ({ data: { assets: [] } }) } } },
      { repo: {} },
      { env: { TAG: "v0.10.1", VERSION: "0.10.1" } },
      () => ({}),
      async () => {
        throw new Error("Unexpected download");
      },
    ),
  ).rejects.toThrow("Missing release asset kb.ui-tokens-0.10.1.tgz");
  await expect(
    downloadAssets(
      github,
      { repo: {} },
      { env: { TAG: "v0.10.1", VERSION: "0.10.1" } },
      () => ({
        mkdirSync: () => {},
        writeFileSync: () => {
          throw new Error("Unexpected write");
        },
      }),
      async () => ({ ok: false, status: 503 }),
    ),
  ).rejects.toThrow("Download failed for kb.ui-tokens-0.10.1.tgz: 503");
  const assets = job("release", "assets").steps;
  const check = assets.find((step) => step.run === "bun run check");
  expect(check?.env?.KBUI_RELEASE_DIR).toBe(
    `\${{ github.event_name != 'workflow_dispatch' && 'release' || '' }}`,
  );
  expect(check?.env?.KBUI_RELEASE_TAG).toBe(`\${{ matrix.release.tag_name }}`);
  expect(assets.some((step) => step.run?.includes("bun pm pack"))).toBe(false);
  const upload = job("release", "upload").steps.find((step) =>
    step.run?.includes("gh release upload"),
  );
  expect(upload?.if).toBe("github.event_name != 'workflow_dispatch'");
  if (!upload?.run) throw new Error("Missing upload step");
  const dir = mkdtempSync(resolve(tmpdir(), "kbui-upload-"));
  try {
    mkdirSync(resolve(dir, "release"));
    writeFileSync(resolve(dir, "release/a.tgz"), "new");
    writeFileSync(resolve(dir, "release/b.tgz"), "original");
    const retry = (existing: string) =>
      Bun.spawnSync(
        [
          "bash",
          "-euo",
          "pipefail",
          "-c",
          `
        gh() {
          case "$2" in
            view) echo b.tgz ;;
            download) printf %s "$EXISTING" ;;
            upload) echo "$@" ;;
            *) exit 2 ;;
          esac
        }
        ${upload.run}`,
        ],
        {
          cwd: dir,
          env: {
            ...process.env,
            EXISTING: existing,
            TAG: "v0.10.1",
            GITHUB_REPOSITORY: "test/kbui",
          },
        },
      );
    const partial = retry("original");
    expect(partial.exitCode).toBe(0);
    expect(partial.stdout.toString()).toContain("release/a.tgz");
    expect(partial.stdout.toString()).not.toContain("release/b.tgz");
    const conflict = retry("different");
    expect(conflict.exitCode).not.toBe(0);
    expect(conflict.stdout.toString()).not.toContain("release upload");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("PR previews reuse either existing CI Storybook build", () => {
  for (const key of ["check", "browser-built"]) {
    const upload = job("ci", key).steps.find((step) => step.name === "Save preview");
    expect(upload).toBeDefined();
    expect(upload?.with?.path).toBe("apps/storybook/dist/storybook/");
    expect(upload?.with?.name).toBe(`storybook-\${{ github.sha }}`);
    expect(upload?.with?.["if-no-files-found"]).toBe("error");
    expect(upload?.if).toContain("github.event_name == 'pull_request'");
    expect(upload?.if).toContain(
      "github.event.pull_request.head.repo.full_name == github.repository",
    );
  }
  const compile = job("ci", "check").steps.find((step) => step.run?.includes("build-storybook"));
  expect(compile?.run).toContain("--output-dir dist/storybook");
  const deploy = job("ci", "preview");
  expect(deploy.needs).toEqual(["browser"]);
  const download = deploy.steps.find((step) => step.uses === "actions/download-artifact@v4");
  expect(download?.with?.name).toBe(`storybook-\${{ github.sha }}`);
  expect(download?.with?.path).toBe("deployment/site/public");
  expect(JSON.stringify(deploy.steps)).not.toMatch(/build-storybook|build:site|validate:site/);
});

test("preview credentials stay behind successful same-repository PR validation", () => {
  const preview = job("ci", "preview");
  const allows = new Function("github", "needs", "cancelled", `return (${preview.if})`);
  for (const [event_name, full_name, result, cancelled, expected] of [
    ["pull_request", "example/ui", "success", false, true],
    ["pull_request", "example/ui", "success", true, false],
    ["pull_request", "example/ui", "skipped", false, false],
    ["pull_request", "example/ui", "failure", false, false],
    ["pull_request", "example/ui", "cancelled", false, false],
    ["push", "example/ui", "success", false, false],
    ["pull_request", "fork/ui", "success", false, false],
  ] as const) {
    const github = {
      event_name,
      repository: "example/ui",
      event: { pull_request: { head: { repo: { full_name } } } },
    };
    expect(allows(github, { browser: { result } }, () => cancelled)).toBe(expected);
  }
  expect(preview.environment?.name).toBe("kbui-preview");
  expect(preview.permissions).toEqual({
    contents: "read",
    deployments: "write",
    "pull-requests": "write",
  });
  expect(JSON.stringify(workflow("ci").on)).not.toContain("pull_request_target");
  const deploy = preview.steps.find((step) => step.name === "Deploy preview");
  expect(deploy?.env?.CLOUDFLARE_API_TOKEN).toBe(`\${{ secrets.CLOUDFLARE_API_TOKEN }}`);
  expect(preview.steps.filter((step) => step.env?.CLOUDFLARE_API_TOKEN)).toHaveLength(1);
  expect(deploy?.run).toContain("npm run configure:preview");
  expect(deploy?.run).toContain("npm run upload:preview");
  expect(deploy?.run).toContain(`--preview-alias "pr-\${PR_NUMBER}"`);
});

test("PR aliases identify separate URLs without deploying production traffic", () => {
  const preview = job("ci", "preview");
  const url = preview.environment?.url ?? "";
  expect(url.replace(`\${{ github.event.number }}`, "57")).toBe(
    "https://pr-57-kbui-site-preview.khallilbailey.workers.dev",
  );
  expect(url.replace(`\${{ github.event.number }}`, "58")).toBe(
    "https://pr-58-kbui-site-preview.khallilbailey.workers.dev",
  );
  const manifest = JSON.parse(readFileSync(`${root}/deployment/site/package.json`, "utf8"));
  expect(manifest.scripts["configure:preview"]).toBe(
    "cf workers triggers deploy --prebuilt --mode preview",
  );
  expect(manifest.scripts["upload:preview"]).toBe(
    "cf workers versions create --prebuilt --mode preview",
  );
  expect(JSON.stringify(preview.steps)).not.toContain("npm run deploy");
});

const commentContext = {
  repo: { owner: "example", repo: "ui" },
  payload: { number: 59, pull_request: { head: { sha: "abc123" } } },
};
const commentMarker = "<!-- kbui-storybook-preview -->";

async function runPreviewComment(
  comments: unknown[],
  files: { filename: string }[] = [],
  entries: Record<string, unknown>[] = [],
  current = { state: "open", head: commentContext.payload.pull_request.head },
) {
  const steps = job("ci", "preview").steps;
  const step = steps.find((step) => step.name === "Post preview link");
  if (!step) throw new Error("Missing preview comment step");
  expect(step?.uses).toBe("actions/github-script@v7");
  expect(steps.indexOf(step)).toBeGreaterThan(
    steps.findIndex((step) => step.name === "Deploy preview"),
  );
  expect(step?.if).toBe("steps.preview-state.outputs.open == 'true'");
  const writes: { kind: string; parameters: Record<string, unknown> }[] = [];
  const listComments = () => {};
  const listFiles = () => {};
  const github = {
    paginate: async (endpoint: unknown, parameters: Record<string, unknown>) => {
      if (endpoint === listFiles) {
        expect(parameters).toEqual({ ...commentContext.repo, pull_number: 59, per_page: 100 });
        return files;
      }
      expect(endpoint).toBe(listComments);
      expect(parameters).toEqual({ ...commentContext.repo, issue_number: 59, per_page: 100 });
      return comments;
    },
    rest: {
      pulls: { listFiles, get: async () => ({ data: current }) },
      issues: {
        listComments,
        createComment: async (parameters: Record<string, unknown>) => {
          writes.push({ kind: "create", parameters });
        },
        updateComment: async (parameters: Record<string, unknown>) => {
          writes.push({ kind: "update", parameters });
        },
      },
    },
  };
  const script = step?.with?.script;
  expect(typeof script).toBe("string");
  const requireFixture = (name: string) => {
    if (name === "node:path") return { posix };
    expect(name).toBe("node:fs");
    return {
      readFileSync: (path: string, encoding: string) => {
        expect(path).toBe("deployment/site/public/index.json");
        expect(encoding).toBe("utf8");
        return JSON.stringify({
          entries: Object.fromEntries(entries.map((entry, i) => [i, entry])),
        });
      },
    };
  };
  await new Function("github", "context", "require", `return (async () => {${script}})()`)(
    github,
    commentContext,
    requireFixture,
  );
  return writes;
}

test("a closed or superseded PR receives no preview comment after upload", async () => {
  for (const current of [
    { state: "closed", head: { sha: "abc123" } },
    { state: "open", head: { sha: "newer" } },
  ]) {
    expect(await runPreviewComment([], [], [], current)).toEqual([]);
  }
});

test("successful preview posts its URL to the PR conversation", async () => {
  const writes = await runPreviewComment([]);
  expect(writes).toHaveLength(1);
  expect(writes[0]?.kind).toBe("create");
  expect(writes[0]?.parameters).toMatchObject({ ...commentContext.repo, issue_number: 59 });
  expect(writes[0]?.parameters.body).toContain(commentMarker);
  expect(writes[0]?.parameters.body).toContain(
    "[Browse all stories](https://pr-59-kbui-site-preview.khallilbailey.workers.dev)",
  );
  expect(writes[0]?.parameters.body).toContain("abc123");
});

test("preview links use built story IDs and documentation routes for changed PR files", async () => {
  const writes = await runPreviewComment(
    [],
    [
      { filename: "packages/react/src/components/Heading/Heading.stories.tsx" },
      { filename: "apps/storybook/docs/Tokens.mdx" },
    ],
    [
      {
        id: "custom-heading--article",
        type: "story",
        title: "Heading",
        name: "Article",
        importPath: "../../packages/react/src/components/Heading/Heading.stories.tsx",
      },
      {
        id: "tokens--docs",
        type: "docs",
        title: "Tokens",
        name: "Docs",
        importPath: "./docs/Tokens.mdx",
      },
      {
        id: "heading--docs",
        type: "docs",
        title: "Heading",
        name: "Docs",
        importPath: "../../packages/react/src/components/Heading/Heading.stories.tsx",
      },
      {
        id: "button--default",
        type: "story",
        title: "Button",
        name: "Default",
        importPath: "../../packages/react/src/components/Button/Button.stories.tsx",
      },
    ],
  );
  const body = writes[0]?.parameters.body as string;
  expect(body).toContain(
    "[Heading / Article](https://pr-59-kbui-site-preview.khallilbailey.workers.dev/?path=/story/custom-heading--article)",
  );
  expect(body).toContain("?path=/docs/tokens--docs");
  expect(body).not.toContain("heading--docs");
  expect(body).not.toContain("button--default");
  expect(body).toContain("Browse all stories");
});

test("component-only changes link affected indexed stories and skip unrelated sources", async () => {
  const writes = await runPreviewComment(
    [],
    [{ filename: "apps/storybook/site/Catalog.tsx" }],
    [
      {
        id: "catalog--browse",
        type: "story",
        title: "Catalog [browse]",
        name: "Browse",
        importPath: "./stories/Catalog.stories.tsx",
        componentPath: "./site/Catalog.tsx",
      },
      {
        id: "removed--story",
        type: "story",
        title: "Removed",
        name: "Story",
        importPath: "./stories/Removed.stories.tsx",
      },
    ],
  );
  const body = writes[0]?.parameters.body as string;
  expect(body).toContain("?path=/story/catalog--browse");
  expect(body).toContain("Catalog \\[browse\\]");
  expect(body).not.toContain("removed--story");
});

test("shared dependency changes keep browse fallback without claiming changed stories", async () => {
  const writes = await runPreviewComment([], [{ filename: "packages/tokens/src/tokens.json" }]);
  const body = writes[0]?.parameters.body as string;
  expect(body).toContain("Browse all stories");
  expect(body).not.toContain("### Changed stories");
});

test("large story changes keep comment bounded and retain browse access", async () => {
  const entries = Array.from({ length: 45 }, (_, i) => ({
    id: `catalog--story-${i}`,
    type: "story",
    title: "Catalog",
    name: `Story ${i}`,
    importPath: "./stories/Catalog.stories.tsx",
  }));
  const writes = await runPreviewComment(
    [],
    [{ filename: "apps/storybook/stories/Catalog.stories.tsx" }],
    entries,
  );
  const body = writes[0]?.parameters.body as string;
  expect(body.match(/\?path=\/story\//g)).toHaveLength(40);
  expect(body).toContain("Showing 40 of 45");
  expect(body).toContain("Browse all stories");
});

test("later previews update the existing Actions comment without duplicates", async () => {
  const writes = await runPreviewComment([
    { id: 10, body: commentMarker, user: { type: "User", login: "reviewer" } },
    { id: 11, body: "Unrelated automation", user: { login: "github-actions[bot]" } },
    { id: 12, body: commentMarker, user: { login: "github-actions[bot]" } },
  ]);
  expect(writes).toHaveLength(1);
  expect(writes[0]?.kind).toBe("update");
  expect(writes[0]?.parameters).toMatchObject({ ...commentContext.repo, comment_id: 12 });
  expect(writes[0]?.parameters.body).toContain("abc123");
});

test("every npm publication and recovery verifies registry READMEs after publishing", () => {
  const steps = job("release", "publish").steps;
  const publish = steps.findIndex((step) => step.name === "Publish each tarball to npm");
  const verify = steps.findIndex((step) => step.name === "Verify published READMEs and integrity");
  expect(verify).toBeGreaterThan(publish);
  expect(steps[verify]?.if).toBeUndefined();
  expect(steps[verify]?.run).toBe("node scripts/release-readmes.ts release");
  expect(steps[verify]?.env?.ALLOW_HISTORICAL).toBe(
    `\${{ github.event_name == 'workflow_dispatch' }}`,
  );
  expect(steps.some((step) => step.uses === "actions/checkout@v4")).toBe(true);
});

test("push and manual runs share a publication lock and select main only", () => {
  const pre = workflow("prerelease");
  expect(pre.concurrency).toEqual({ group: "prerelease", queue: "max" });
  expect(pre.on.push?.branches).toEqual(["main"]);
  expect(pre.on.push?.paths).toEqual([
    "bun.lock",
    "package.json",
    "tsconfig.base.json",
    "packages/**",
    "!packages/react/src/protocol/**",
    "!packages/react/src/**/*.card.ts",
    "!packages/react/src/**/*.placement.*",
    "!packages/**/*.md",
    "!packages/**/docs/**",
    "!packages/**/*.stories.*",
    "!packages/**/*.test.*",
  ]);
  expect(pre.on.pull_request).toBeUndefined();
  expect(pre.on.workflow_dispatch?.inputs.version).toBeUndefined();
  expect(job("prerelease", "prerelease").if).toBe("github.ref == 'refs/heads/main'");
  expect(
    job("prerelease", "prerelease").steps.find((s) => s.uses?.startsWith("actions/checkout"))?.with
      ?.ref,
  ).toBe(`\${{ github.sha }}`);
  expect(pre.on.workflow_dispatch?.inputs.dry_run).toMatchObject({
    required: false,
    type: "boolean",
    default: true,
  });
  const publish = job("prerelease", "prerelease");
  expect(publish.permissions).toEqual({ contents: "read", "id-token": "write" });
  const serialized = JSON.stringify(publish.steps);
  expect(serialized).not.toMatch(/NPM_TOKEN|NODE_AUTH_TOKEN|secrets\./);
  expect(serialized).not.toMatch(/\bgit (commit|push|tag)\b/);
  expect(serialized).not.toContain("release-please");
});

test("prerelease workflow sets workspace lockstep versions", () => {
  const steps = job("prerelease", "prerelease").steps;
  const setVersion = steps.find((s) => s.name === "Set temporary prerelease version");
  if (!setVersion?.run) throw new Error("Missing Set temporary prerelease version step");

  const dir = mkdtempSync(resolve(tmpdir(), "kbui-prerelease-ver-"));
  try {
    for (const rel of [
      "package.json",
      "packages/tokens/package.json",
      "packages/css/package.json",
      "packages/react/package.json",
    ]) {
      const target = resolve(dir, rel);
      mkdirSync(resolve(target, ".."), { recursive: true });
      const data =
        rel === "packages/react/package.json"
          ? {
              name: "@kb.ui/react",
              version: "0.14.2",
              dependencies: { "@kb.ui/tokens": "0.14.2", clsx: "^2.1.1" },
            }
          : { name: rel === "package.json" ? "kbui" : rel, version: "0.14.2" };
      writeFileSync(target, `${JSON.stringify(data, null, 2)}\n`);
    }
    const result = Bun.spawnSync(["bash", "-euo", "pipefail", "-c", setVersion.run], {
      cwd: dir,
      env: { ...process.env, VERSION: "0.15.0-next.0" },
    });
    expect(result.exitCode, result.stderr.toString()).toBe(0);
    for (const rel of [
      "package.json",
      "packages/tokens/package.json",
      "packages/css/package.json",
      "packages/react/package.json",
    ]) {
      const parsed = JSON.parse(readFileSync(resolve(dir, rel), "utf8"));
      expect(parsed.version, rel).toBe("0.15.0-next.0");
      if (rel === "packages/react/package.json") {
        expect(parsed.dependencies["@kb.ui/tokens"]).toBe("0.15.0-next.0");
        expect(parsed.dependencies.clsx).toBe("^2.1.1");
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  const gates = steps.find((s) => s.run?.includes("bun run check:tokens"));
  expect(workflow("prerelease").on.workflow_dispatch?.inputs.baseline).toMatchObject({
    required: true,
    type: "string",
  });
  expect(gates?.env?.BASELINE).toBe(`\${{ github.event.before || inputs.baseline }}`);
  expect(gates?.run).toBe('bun run check && bun run check:tokens --base "$BASELINE"');
  const rebuild = steps.findIndex((step) => step.run?.includes("bun run build"));
  expect(rebuild).toBeGreaterThan(steps.indexOf(setVersion));
  expect(steps[rebuild]?.run).toContain("bun run test:artifacts");
  expect(steps[rebuild]?.env?.KBUI_RELEASE_DIR).toBe(`\${{ github.workspace }}/release`);
});
test("prerelease workflow publishes under next in order", () => {
  const steps = job("prerelease", "prerelease").steps;
  const publish = steps.find((s) => s.name === "Publish prerelease tarballs to npm");
  if (!publish?.run) throw new Error("Missing Publish prerelease tarballs to npm step");
  expect(publish.if).toBe(
    `\${{ steps.scope.outputs.changed == 'true' && inputs.dry_run != true }}`,
  );

  const pubDir = mkdtempSync(resolve(tmpdir(), "kbui-prerelease-pub-"));
  try {
    mkdirSync(resolve(pubDir, "release"));
    mkdirSync(resolve(pubDir, "bin"));
    for (const pkg of ["tokens", "css", "react"]) {
      writeFileSync(resolve(pubDir, `release/kb.ui-${pkg}-0.15.0-next.0.tgz`), "tgz");
    }
    const callsFile = resolve(pubDir, "calls");
    writeFileSync(
      resolve(pubDir, "bin/npm"),
      `#!/bin/sh
if [ -n "$REGISTRY" ]; then echo "$REGISTRY"; exit 0; fi
echo "$*" >> "$CALLS"
case "$1" in
  view) exit 1 ;;
  publish) case "$2" in ./*) test -e "$2" || exit 23 ;; *) exit 23 ;; esac ;;
esac
`,
    );
    chmodSync(resolve(pubDir, "bin/npm"), 0o755);
    const recheck = steps.find((s) => s.name === "Reject stale source or occupied version");
    if (!recheck?.run) throw new Error("Missing pre-publish validation");
    writeFileSync(
      resolve(pubDir, "bin/git"),
      `#!/bin/sh
case "$1" in
  show) if [ "$2" = "HEAD:bun.lock" ]; then echo '{"packages":{"react":[]}}'; exit; fi
    echo '{"version":"0.14.2"}';;
  diff) case " $* " in *" bun.lock "*) ;; *) [ "$CHANGED" != bun.lock ] || exit 0;; esac
    printf '%s' "$CHANGED";;
esac
`,
    );
    chmodSync(resolve(pubDir, "bin/git"), 0o755);
    mkdirSync(resolve(pubDir, "scripts"));
    writeFileSync(
      resolve(pubDir, "scripts/next-prerelease-version.ts"),
      readFileSync(resolve(root, "scripts/next-prerelease-version.ts")),
    );
    mkdirSync(resolve(pubDir, "packages/tokens"), { recursive: true });
    writeFileSync(resolve(pubDir, "packages/tokens/package.json"), '{"version":"0.15.0-next.0"}');
    const validationScript = recheck.run;
    const validate = (changed: string, versions: string[]) =>
      Bun.spawnSync(["bash", "-eo", "pipefail", "-c", validationScript], {
        cwd: pubDir,
        env: {
          ...process.env,
          PATH: `${resolve(pubDir, "bin")}:${process.env.PATH}`,
          VERSION: "0.15.0-next.0",
          CHANGED: changed,
          REGISTRY: JSON.stringify({ "dist-tags": {}, versions }),
        },
      });
    const select = steps.find((s) => s.name === "Select package changes");
    if (!select?.run) throw new Error("Missing push selection");
    const output = resolve(pubDir, "output");
    const push = Bun.spawnSync(["bash", "-eo", "pipefail", "-c", select.run], {
      cwd: pubDir,
      env: {
        ...process.env,
        PATH: `${resolve(pubDir, "bin")}:${process.env.PATH}`,
        BEFORE: "parent",
        CHANGED: "bun.lock",
        GITHUB_EVENT_NAME: "push",
        GITHUB_OUTPUT: output,
      },
    });
    expect(push.exitCode, push.stderr.toString()).toBe(0);
    expect(readFileSync(output, "utf8").trim()).toBe("changed=true");
    const fresh = validate("", ["0.14.2"]);
    expect(fresh.exitCode, fresh.stderr.toString()).toBe(0);
    expect(validate("packages/react/src/index.ts", ["0.14.2"]).exitCode).not.toBe(0);
    expect(validate("", ["0.15.0-next.0"]).exitCode).not.toBe(0);
    const pubResult = Bun.spawnSync(["bash", "-euo", "pipefail", "-c", publish.run], {
      cwd: pubDir,
      env: {
        ...process.env,
        PATH: `${resolve(pubDir, "bin")}:${process.env.PATH}`,
        CALLS: callsFile,
        VERSION: "0.15.0-next.0",
      },
    });
    expect(pubResult.exitCode, pubResult.stderr.toString()).toBe(0);
    expect(readFileSync(callsFile, "utf8")).toBe(
      `${[
        "publish ./release/kb.ui-tokens-0.15.0-next.0.tgz --tag next --access public",
        "publish ./release/kb.ui-css-0.15.0-next.0.tgz --tag next --access public",
        "publish ./release/kb.ui-react-0.15.0-next.0.tgz --tag next --access public",
      ].join("\n")}\n`,
    );
  } finally {
    rmSync(pubDir, { recursive: true, force: true });
  }

  const verify = steps.find((s) => s.name === "Verify next dist-tag and unchanged latest");
  if (!verify?.run) throw new Error("Missing Verify next dist-tag and unchanged latest step");
  expect(verify.if).toBe(`\${{ steps.scope.outputs.changed == 'true' && inputs.dry_run != true }}`);
  expect(verify.run).toContain("npm view");
  expect(verify.run).toContain("@next");
  expect(verify.run).toContain("dist-tags.latest");
  expect(verify.run).toContain("seq 1 20");
  expect(verify.run).toContain("sleep 15");
});

test("both preview uploads inspect the built directory immediately before upload", () => {
  for (const key of ["check", "browser-built"]) {
    const steps = job("ci", key).steps;
    const index = steps.findIndex((step) => step.name === "Save preview");
    expect(steps[index - 1]?.run).toBe("bun scripts/site-stage.ts --preview");
    expect(steps[index - 1]?.if).toBe(steps[index]?.if);
  }
});

test("production checks the packaged output before upload", () => {
  const steps = job("ci", "browser-built").steps;
  const index = steps.findIndex((step) => step.id === "production_artifact");
  expect(steps[index - 1]?.run).toBe("bun scripts/site-stage.ts --production");
  expect(steps[index - 1]?.if).toBeUndefined();
});

test("the code gate checks the docs image even when browser tests are skipped", () => {
  const step = job("ci", "check").steps.find(
    (item) => item.run === "bash scripts/check-docs-image.sh",
  );
  expect(step).toBeDefined();
  expect(step?.if).toBeUndefined();
  expect(step?.env?.BASE_SHA).toBe(`\${{ github.event.pull_request.base.sha }}`);
});
