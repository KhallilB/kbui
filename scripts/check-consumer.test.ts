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

import {
  checkChatLock,
  checkNoChatInstalled,
  checkNoReactInstalled,
  peerReactTargets,
} from "./check-consumer";

const script = resolve(import.meta.dir, "check-consumer.ts");
const fixtures: string[] = [];
afterEach(() => {
  for (const path of fixtures.splice(0)) rmSync(path, { recursive: true, force: true });
});

const phases = ["pack", "pack", "install", "lock", "guard", "types", "smoke"];
const failurePhases = ["pack", "install", "lock", "guard", "types", "smoke"];

function check(failure = "") {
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
if (phase === "install") {
  if (!fs.existsSync(args[1]) || !fs.existsSync(args[2])) process.exit(24);
  fs.mkdirSync(path.join(process.cwd(), "node_modules/@kb.ui/react/dist"), { recursive: true });
  fs.writeFileSync(
    path.join(process.cwd(), "node_modules/@kb.ui/react/dist/styles.css"),
    ".kb-button { color: inherit; }\\n",
  );
}
`,
    );
    chmodSync(path, 0o755);
  }
  const result = Bun.spawnSync([process.execPath, script, "--root-only", root], {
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

test("checks prerelease React and tokens in isolation and cleans up", () => {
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

for (const failure of failurePhases) {
  test(`${failure} failure stops later checks and removes temporary files`, () => {
    const { result, calls, temporary } = check(failure);
    expect(result.exitCode).not.toBe(0);
    expect(calls.map((call) => call.phase)).toEqual(phases.slice(0, phases.indexOf(failure) + 1));
    expect(temporary).toEqual([]);
  });
}

test("chat must resolve the exact companion from its release tarball", () => {
  const core = "https://example.com/core.tgz";
  const chat = "https://example.com/chat.tgz";
  const packages = {
    "node_modules/@kb.ui/chat": { resolved: chat, dependencies: { "@kb.ui/chat-core": "0.1.0" } },
    "node_modules/@kb.ui/chat-core": { resolved: core, version: "0.1.0" },
  };
  expect(() => checkChatLock(packages, [core, chat])).not.toThrow();
  expect(() => checkChatLock(packages, ["https://example.com/other.tgz", chat])).toThrow("release");
  expect(() =>
    checkChatLock(
      {
        ...packages,
        "node_modules/@kb.ui/chat/node_modules/@kb.ui/chat-core": { resolved: "registry" },
      },
      [core, chat],
    ),
  ).toThrow("release");
  packages["node_modules/@kb.ui/chat"].dependencies["@kb.ui/chat-core"] = "workspace:*";
  expect(() => checkChatLock(packages, [core, chat])).toThrow("release");
});

test("react-only consumer rejects any installed chat packages, files, or CSS", async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "kbui-no-chat-")));
  fixtures.push(dir);
  await expect(checkNoChatInstalled(dir)).rejects.toThrow("Missing @kb.ui/react");

  const reactDist = join(dir, "node_modules/@kb.ui/react/dist");
  mkdirSync(reactDist, { recursive: true });
  writeFileSync(join(reactDist, "styles.css"), ".kb-button { display: inline-flex; }\n");
  await expect(checkNoChatInstalled(dir)).resolves.toBeUndefined();

  writeFileSync(join(reactDist, "styles.css"), ".kb-chat-thread { display: grid; }\n");
  await expect(checkNoChatInstalled(dir)).rejects.toThrow("chat");

  writeFileSync(join(reactDist, "styles.css"), ".kb-button { display: inline-flex; }\n");
  writeFileSync(join(reactDist, "chat.js"), "export {};\n");
  await expect(checkNoChatInstalled(dir)).rejects.toThrow("chat");
  rmSync(join(reactDist, "chat.js"));

  mkdirSync(join(dir, "node_modules/@kb.ui/chat-core"), { recursive: true });
  await expect(checkNoChatInstalled(dir)).rejects.toThrow("chat");
});

test("standalone chat-core consumer rejects any installed React or chat adapter packages", async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "kbui-no-react-")));
  fixtures.push(dir);
  mkdirSync(join(dir, "node_modules/@kb.ui/chat-core"), { recursive: true });
  await expect(checkNoReactInstalled(dir)).resolves.toBeUndefined();

  for (const pkg of ["react", "react-dom", "@kb.ui/react", "@kb.ui/chat"]) {
    const target = join(dir, "node_modules", pkg);
    mkdirSync(target, { recursive: true });
    await expect(checkNoReactInstalled(dir)).rejects.toThrow(pkg);
    rmSync(target, { recursive: true, force: true });
  }
});

test("chat peer matrix covers both 0.15.x and 0.17.x @kb.ui/react peers", () => {
  expect(peerReactTargets("0.17.0", "/tmp/react.tgz")).toEqual([
    { label: "0.15.x", prefix: "0.15.", spec: "@kb.ui/react@0.15.0" },
    { label: "0.17.x", prefix: "0.17.", spec: "/tmp/react.tgz" },
  ]);
  expect(peerReactTargets("0.18.0", "/tmp/react.tgz")).toEqual([
    { label: "0.15.x", prefix: "0.15.", spec: "@kb.ui/react@0.15.0" },
    { label: "0.17.x", prefix: "0.17.", spec: "@kb.ui/react@0.17.0" },
  ]);
});
