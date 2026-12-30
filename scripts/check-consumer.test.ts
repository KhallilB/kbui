import { afterEach, expect, test } from "bun:test";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const script = resolve(import.meta.dir, "check-consumer.ts");
const fixtures: string[] = [];
afterEach(() => {
  for (const path of fixtures.splice(0)) rmSync(path, { recursive: true, force: true });
});

const phases = ["pack", "pack", "install", "lock", "guard", "types", "smoke"];
const failurePhases = ["pack", "install", "lock", "guard", "types", "smoke"];

function check(failure = "", reuse = false) {
  const fixture = realpathSync(mkdtempSync(join(tmpdir(), "kbui-consumer-contract-")));
  fixtures.push(fixture);
  const root = join(fixture, "repo with spaces");
  const temporary = join(fixture, "temporary space");
  const bin = join(fixture, "bin");
  const log = join(fixture, "calls.jsonl");
  mkdirSync(join(root, "packages/react"), { recursive: true });
  mkdirSync(join(root, "packages/tokens"), { recursive: true });
  mkdirSync(join(root, ".github/consumer"), { recursive: true });
  mkdirSync(temporary);
  mkdirSync(bin);
  writeFileSync(log, "");
  writeFileSync(join(root, "packages/react/package.json"), '{"name":"@fixture/react"}');
  writeFileSync(join(root, "packages/tokens/package.json"), '{"name":"@fixture/tokens"}');
  writeFileSync(join(root, ".github/consumer/package.json"), '{"private":true}');
  writeFileSync(join(root, ".github/consumer/smoke.ts"), "");
  for (const command of ["bun", "bunx"]) {
    const path = join(bin, command);
    writeFileSync(
      path,
      `#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const args = process.argv.slice(2);
const phase = path.basename(process.argv[1]) === "bunx" ? "types"
  : args[0] === "pm" ? "pack" : args[0] === "add" ? "install"
  : args[0] === "install" ? "lock" : args[0] === "smoke.ts" ? "smoke" : "guard";
fs.appendFileSync(process.env.CALLS, JSON.stringify({ phase, args, cwd: process.cwd() }) + "\\n");
if (phase === process.env.FAIL_PHASE) process.exit(23);
if (phase === "pack") {
  const name = path.basename(process.cwd());
  const tarball = path.join(args[args.indexOf("--destination") + 1], \`packed \${name}.tgz\`);
  fs.writeFileSync(tarball, "fixture");
  console.log(tarball);
}
if (phase === "install" && (!fs.existsSync(args[1]) || !fs.existsSync(args[2]))) process.exit(24);
`,
    );
    chmodSync(path, 0o755);
  }
  const archives = {
    react: join(root, "inspected react.tgz"),
    tokens: join(root, "inspected tokens.tgz"),
  };
  if (reuse) for (const path of Object.values(archives)) writeFileSync(path, "fixture");
  const args = reuse
    ? [
        "-e",
        `import { checkConsumer } from ${JSON.stringify(script)}; await checkConsumer(process.cwd(), ${JSON.stringify(archives)})`,
      ]
    : [script, root];
  const result = Bun.spawnSync([process.execPath, ...args], {
    cwd: root,
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      CALLS: log,
      FAIL_PHASE: failure,
      TMPDIR: temporary,
      TMP: temporary,
      TEMP: temporary,
    },
  });
  const calls = readFileSync(log, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as { phase: string; args: string[]; cwd: string });
  return { result, calls, temporary: readdirSync(temporary), root };
}

test("checks the packed artifact in an isolated consumer and removes temporary files", () => {
  const { result, calls, temporary, root } = check();
  expect(result.exitCode).toBe(0);
  expect(calls.map((call) => call.phase)).toEqual(phases);
  const install = calls[2];
  if (!install) throw new Error("Missing consumer install");
  expect(calls[0]?.cwd).toBe(join(root, "packages/react"));
  expect(calls[1]?.cwd).toBe(join(root, "packages/tokens"));
  expect(install.args[1]).toEndWith("packed react.tgz");
  expect(install.args[2]).toEndWith("packed tokens.tgz");
  for (const call of calls.slice(2)) {
    expect(call.cwd.startsWith(root)).toBe(false);
    expect(call.cwd).toBe(install.cwd);
  }
  expect(calls[3]?.args).toEqual(["install", "--frozen-lockfile"]);
  expect(calls[4]?.args).toEqual(["node_modules/@fixture/react/dist/check-versions.js"]);
  expect(calls[5]?.args).toEqual(["--no-install", "tsc", "-p", "."]);
  expect(calls[6]?.args).toEqual(["smoke.ts"]);
  expect(temporary).toEqual([]);
});

test("consumer installs the inspected archives without repacking", () => {
  const { result, calls, root } = check("", true);
  expect(result.exitCode).toBe(0);
  expect(calls.map((call) => call.phase)).toEqual(phases.slice(2));
  expect(calls[0]?.args).toEqual([
    "add",
    join(root, "inspected react.tgz"),
    join(root, "inspected tokens.tgz"),
  ]);
});

for (const failure of failurePhases) {
  test(`${failure} failure stops later checks and removes temporary files`, () => {
    const { result, calls, temporary } = check(failure);
    expect(result.exitCode).not.toBe(0);
    expect(calls.map((call) => call.phase)).toEqual(phases.slice(0, phases.indexOf(failure) + 1));
    expect(temporary).toEqual([]);
  });
}
