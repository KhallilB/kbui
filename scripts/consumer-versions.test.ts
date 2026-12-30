import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkVersions } from "../packages/react/scripts/check-versions";

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});
async function fixture(versions: Record<string, string>) {
  const root = await mkdtemp(join(tmpdir(), "kbui-consumer-"));
  roots.push(root);
  for (const [name, version] of Object.entries(versions)) {
    const dir = join(root, "node_modules", "@kb.ui", name);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "package.json"), JSON.stringify({ name: `@kb.ui/${name}`, version }));
  }
  return root;
}
test("accepts synchronized React/CSS with optional tokens", async () => {
  await expect(checkVersions(await fixture({ react: "0.4.0", css: "0.4.0" }))).resolves.toBe(
    "0.4.0",
  );
  await expect(
    checkVersions(await fixture({ react: "0.4.0", css: "0.4.0", tokens: "0.4.0" })),
  ).resolves.toBe("0.4.0");
});
test("rejects mixed installed versions, including optional packages", async () => {
  await expect(checkVersions(await fixture({ react: "0.4.0", css: "0.3.0" }))).rejects.toThrow(
    "Mixed KBUI versions",
  );
  await expect(
    checkVersions(await fixture({ react: "0.4.0", css: "0.4.0", tokens: "0.3.0" })),
  ).rejects.toThrow("Mixed KBUI versions");
});
test("accepts the React package alone, which carries the stylesheet", async () => {
  expect(await checkVersions(await fixture({ react: "0.7.0" }))).toBe("0.7.0");
});
test("rejects missing required packages and malformed manifests", async () => {
  await expect(checkVersions(await fixture({ css: "0.4.0" }))).rejects.toThrow("@kb.ui/react");
  const root = await fixture({ react: "0.4.0", css: "0.4.0" });
  await writeFile(join(root, "node_modules/@kb.ui/css/package.json"), "{");
  await expect(checkVersions(root)).rejects.toThrow();
});
test("rejects mismatched identity or invalid version instead of skipping it", async () => {
  const root = await fixture({ react: "0.4.0", css: "0.4.0" });
  await writeFile(
    join(root, "node_modules/@kb.ui/css/package.json"),
    JSON.stringify({ name: "elsewhere", version: "0.4.0" }),
  );
  await expect(checkVersions(root)).rejects.toThrow("Invalid KBUI manifest");
  await writeFile(
    join(root, "node_modules/@kb.ui/css/package.json"),
    JSON.stringify({ name: "@kb.ui/css", version: "latest" }),
  );
  await expect(checkVersions(root)).rejects.toThrow("Invalid KBUI manifest");
});

test("CLI exits nonzero for mixed versions and passes synchronized installs", async () => {
  const cli = new URL("../packages/react/scripts/check-versions.ts", import.meta.url).pathname;
  const root = await fixture({ react: "0.4.0", css: "0.3.0" });
  const bad = Bun.spawnSync(["bun", cli, root]);
  expect(bad.exitCode).toBe(1);
  expect(bad.stderr.toString()).toContain("Mixed KBUI versions");
  await writeFile(
    join(root, "node_modules/@kb.ui/css/package.json"),
    JSON.stringify({ name: "@kb.ui/css", version: "0.4.0" }),
  );
  const good = Bun.spawnSync(["bun", cli, root]);
  expect(good.exitCode).toBe(0);
  expect(good.stdout.toString()).toContain("KBUI 0.4.0: synchronized");
});

test.each(["0.4.0-.", "0.4.0-01", "0.4.0+", "00.4.0", "v0.4.0", " 0.4.0"])(
  "rejects malformed SemVer %s",
  async (version) => {
    await expect(checkVersions(await fixture({ react: version, css: version }))).rejects.toThrow(
      "Invalid KBUI manifest",
    );
  },
);
test("accepts valid prerelease and build identifiers", async () => {
  const version = "0.5.0-rc.1+build.2";
  await expect(checkVersions(await fixture({ react: version, css: version }))).resolves.toBe(
    version,
  );
});
test("Node CLI checks installed versions through a symlink", async () => {
  const root = await fixture({ react: "0.4.0", css: "0.3.0" });
  const cli = join(root, "check-versions.mjs");
  await symlink(new URL("../packages/react/dist/check-versions.js", import.meta.url).pathname, cli);
  const result = Bun.spawnSync(["node", cli, root]);
  expect(result.exitCode).toBe(1);
  expect(result.stderr.toString()).toContain("Mixed KBUI versions");
});

test("reports React for five packages on compatible independent release lines", async () => {
  expect(await checkVersions(await chatFixture("0.17.0", "0.2.1"))).toBe("0.17.0");
});
test("rejects an incompatible chat peer even when all versions match", async () => {
  await expect(
    checkVersions(await chatFixture("0.17.0", "0.17.0", ">=0.18.0", "19.3.1", "0.17.0")),
  ).rejects.toThrow("@kb.ui/react >=0.18.0");
});
test("rejects an incompatible chat companion", async () => {
  await expect(
    checkVersions(await chatFixture("0.17.0", "0.2.0", "^0.17.0", "19.3.1", "0.1.0")),
  ).rejects.toThrow("@kb.ui/chat-core 0.1.0");
});

test("requires the chat React peer declaration", async () => {
  const root = await fixture({ react: "0.17.0", chat: "0.17.0" });
  await expect(checkVersions(root)).rejects.toThrow("@kb.ui/react");
});

test("distinguishes builds on the coordinated release line", async () => {
  const root = await fixture({ react: "0.17.0-rc.1+a", tokens: "0.17.0-rc.1+b" });
  await expect(checkVersions(root)).rejects.toThrow("Mixed KBUI versions");
});

async function chatFixture(
  base: string,
  core: string,
  peer = ">=0.15.0 <1.0.0",
  host = "19.3.1",
  exactChat?: string,
) {
  const chat = exactChat ?? "0.1.0";
  const root = await fixture({ react: base, css: base, tokens: base, chat, "chat-core": core });
  const modules = join(root, "node_modules");
  await mkdir(join(modules, "react"));
  await writeFile(
    join(modules, "react/package.json"),
    JSON.stringify({ name: "react", version: host }),
  );
  await writeFile(
    join(modules, "@kb.ui/chat/package.json"),
    JSON.stringify({
      name: "@kb.ui/chat",
      version: chat,
      dependencies: { "@kb.ui/chat-core": exactChat ?? "^0.2.0" },
      peerDependencies: { "@kb.ui/react": peer, react: ">=19" },
    }),
  );
  return root;
}

test.each(["0.15.0", "0.17.0"])(
  "Chat accepts compatible independent versions with %s",
  async (base) => {
    expect(await checkVersions(await chatFixture(base, "0.2.1"))).toBe(base);
  },
);
test("Chat checks its declared peers and companion version", async () => {
  await expect(checkVersions(await chatFixture("0.14.0", "0.2.0"))).rejects.toThrow(
    "requires @kb.ui/react",
  );
  await expect(checkVersions(await chatFixture("0.17.0", "0.3.0"))).rejects.toThrow(
    "requires @kb.ui/chat-core",
  );
  await expect(checkVersions(await chatFixture("0.17.0", "0.2.1", "*", "18.3.1"))).rejects.toThrow(
    "requires react",
  );
  await expect(checkVersions(await fixture({ react: "0.17.0", chat: "0.17.0" }))).rejects.toThrow(
    "Invalid KBUI manifest",
  );
});
test("Chat uses its nested core before the hoisted copy", async () => {
  const root = await chatFixture("0.17.0", "0.3.0");
  const dir = join(root, "node_modules/@kb.ui/chat/node_modules/@kb.ui/chat-core");
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({ name: "@kb.ui/chat-core", version: "0.2.1" }),
  );
  expect(await checkVersions(root)).toBe("0.17.0");
  await rm(dir, { recursive: true });
  await rm(join(root, "node_modules/@kb.ui/chat-core"), { recursive: true });
  await expect(checkVersions(root)).rejects.toThrow("Missing @kb.ui/chat-core");
});
test("standalone core does not change the reported base", async () => {
  expect(await checkVersions(await fixture({ react: "0.17.0", "chat-core": "0.1.0" }))).toBe(
    "0.17.0",
  );
});

test("rejects a nested incompatible React adapter even when the app peer matches", async () => {
  const root = await chatFixture("0.17.0", "0.2.1");
  const dir = join(root, "node_modules/@kb.ui/chat/node_modules/@kb.ui/react");
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({ name: "@kb.ui/react", version: "0.14.0" }),
  );
  await expect(checkVersions(root)).rejects.toThrow("requires @kb.ui/react");
});
