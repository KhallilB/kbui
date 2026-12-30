import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmod, copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "kbui-publish-"));
  await mkdir(join(root, "release"));
  await mkdir(join(root, "package"));
  await mkdir(join(root, "bin"));
  await mkdir(join(root, "scripts"));
  await copyFile(
    join(import.meta.dir, "release-readmes.ts"),
    join(root, "scripts/release-readmes.ts"),
  );
  await writeFile(join(root, "package/README.md"), "# React");
  await writeFile(
    join(root, "registry.mjs"),
    `import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
globalThis.fetch = async (url) => {
  if (url !== "https://registry.npmjs.org/%40kb.ui%2Freact") throw Error(url);
  const state = process.env.REGISTRY;
  if (state === "timeout") throw Error("timeout");
  if (state === "denied") return new Response(null, {status: 403});
  if (state === "malformed") return Response.json({versions: {}});
  const bytes = state === "conflict" ? "other" : readFileSync("release/react.tgz");
  const integrity = "sha512-" + createHash("sha512").update(bytes).digest("base64");
  const version = state === "newer" ? "0.11.0" : state === "present" || state === "conflict" ? "0.10.0" : "0.9.0";
  return Response.json({name: "@kb.ui/react", "dist-tags": {latest: version},
    versions: {[version]: {dist: {integrity: state === "blank" ? " " : integrity}}}}, {status: state === "partial" ? 206 : 200});
};`,
  );
  await writeFile(
    join(root, "bin/npm"),
    `#!/bin/sh
echo "$@" >> "$CALLS"
exit "$PUBLISH_EXIT"
`,
  );
  await chmod(join(root, "bin/npm"), 0o755);
});
afterEach(() => rm(root, { recursive: true, force: true }));

async function publish(name: string, registry = "absent", publishExit = 0) {
  await writeFile(join(root, "package/package.json"), JSON.stringify({ name, version: "0.10.0" }));
  const pack = Bun.spawnSync(["tar", "-czf", "release/react.tgz", "package"], { cwd: root });
  expect(pack.exitCode).toBe(0);
  const workflow = Bun.YAML.parse(
    await Bun.file(new URL("../.github/workflows/release.yml", import.meta.url)).text(),
  ) as { jobs: { publish: { steps: { name?: string; run?: string }[] } } };
  const script = workflow.jobs.publish.steps.find(
    (step) => step.name === "Publish each tarball to npm",
  )?.run;
  if (!script) throw new Error("Missing npm publish step");
  const calls = join(root, "calls");
  const result = Bun.spawnSync(["bash", "-euo", "pipefail", "-c", script], {
    cwd: root,
    env: {
      ...process.env,
      PATH: `${join(root, "bin")}:${process.env.PATH}`,
      CALLS: calls,
      REGISTRY: registry,
      NODE_OPTIONS: "--import ./registry.mjs",
      PUBLISH_EXIT: String(publishExit),
    },
  });
  return {
    exitCode: result.exitCode,
    calls: (await Bun.file(calls).exists()) ? await Bun.file(calls).text() : "",
  };
}

test("legacy scope never contacts npm or attempts publishing", async () => {
  expect(await publish("@kbui/react")).toEqual({ exitCode: 0, calls: "" });
});

test("new scope publishes the validated tarball", async () => {
  expect(await publish("@kb.ui/react")).toEqual({
    exitCode: 0,
    calls: "publish ./release/react.tgz --access public\n",
  });
});

test("reruns skip versions already published", async () => {
  expect(await publish("@kb.ui/react", "present")).toEqual({
    exitCode: 0,
    calls: "",
  });
});

test("publish failures remain failures for bootstrap recovery", async () => {
  expect((await publish("@kb.ui/react", "absent", 7)).exitCode).toBe(7);
});

test("uncertain registry state or different bytes stop publication", async () => {
  for (const state of ["timeout", "denied", "malformed", "blank", "conflict", "partial", "newer"]) {
    const result = await publish("@kb.ui/react", state);
    expect(result.calls, state).not.toContain("publish ");
    expect(result.exitCode, state).not.toBe(0);
  }
});
