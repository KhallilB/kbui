// Needs built dist/. Run through `bun run test:pack`, not `bun run test`.
import { afterAll, describe, expect, test } from "bun:test";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { checkLicense, checkLinks, checkMap, releaseTree } from "./package-content";
import { publishedPackages, releaseTargetsForTag } from "./release";

const root = join(import.meta.dir, "..");
const out = await mkdtemp(join(tmpdir(), "kbui-pack-"));
afterAll(() => rm(out, { recursive: true, force: true }));

const js = new Bun.Transpiler({ loader: "js" });
const packages = await Promise.all(
  (await publishedPackages(root)).map(async ({ path, pkg }) => {
    const dir = dirname(join(root, path));
    const tarball = run(["bun", "pm", "pack", "--quiet", "--destination", out], dir);
    const files = await new Bun.Archive(await Bun.file(resolve(dir, tarball)).bytes()).files();
    const entries = Array.from(files.keys(), (path) => path.replace(/^package\//, ""));
    async function read(entry: string) {
      const file = files.get(`package/${entry}`);
      if (!file) throw new Error(`Cannot read ${entry}`);
      return Buffer.from(await file.arrayBuffer());
    }
    return { dir, pkg, tarball, entries, read };
  }),
);

function run(cmd: string[], cwd: string): string {
  const result = Bun.spawnSync(cmd, { cwd, stderr: "pipe" });
  if (result.exitCode !== 0) throw new Error(`${cmd.join(" ")}: ${result.stderr.toString()}`);
  return result.stdout.toString().trim();
}

test("@kb.ui/react ships the full stylesheet so one install is enough", async () => {
  const react = packages.find(({ pkg }) => pkg.name === "@kb.ui/react");
  if (!react) throw new Error("@kb.ui/react is not published");
  const { entries } = react;
  expect(entries).toContain("dist/styles.css");
  expect(entries).toContain("docs/components/Button.md");
  expect(entries).toContain("docs/components/Input.md");
  const pkg = react.pkg as { exports?: Record<string, unknown>; sideEffects?: unknown };
  expect(pkg.exports?.["./styles.css"]).toBe("./dist/styles.css");
  expect(pkg.sideEffects).toEqual(["*.css"]);
  const shipped = await Bun.file(join(react.dir, "dist/styles.css")).text();
  expect(shipped).toBe(await Bun.file(join(root, "packages/css/dist/styles.css")).text());
});

test("@kb.ui/react/motion ships as a CSS-free subpath that imports only React", async () => {
  const react = packages.find(({ pkg }) => pkg.name === "@kb.ui/react");
  if (!react) throw new Error("@kb.ui/react is not published");
  const pkg = react.pkg as { exports?: Record<string, unknown> };
  expect(pkg.exports?.["./motion"]).toEqual({
    types: "./dist/motion/index.d.ts",
    default: "./dist/motion.js",
  });
  const { entries } = react;
  expect(entries).toContain("dist/motion.js");
  expect(entries).toContain("dist/motion/index.d.ts");

  const seen = new Set<string>();
  const bare = new Set<string>();
  const queue = [join(react.dir, "dist/motion.js")];
  for (let file = queue.pop(); file; file = queue.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    const source = await Bun.file(file).text();
    for (const { path: specifier } of js.scan(source).imports) {
      if (specifier.startsWith(".")) queue.push(join(dirname(file), specifier));
      else bare.add(specifier);
    }
  }
  expect([...seen].filter((file) => file.endsWith(".css"))).toEqual([]);
  expect([...bare]).toEqual(["react"]);
});

test("@kb.ui/tokens/theme ships as a zero-dependency, CSS-free subpath", async () => {
  const tokens = packages.find(({ pkg }) => pkg.name === "@kb.ui/tokens");
  if (!tokens) throw new Error("@kb.ui/tokens is not published");
  const pkg = tokens.pkg as { exports?: Record<string, unknown>; sideEffects?: unknown };
  expect(pkg.exports?.["./theme"]).toEqual({
    types: "./dist/theme.d.ts",
    default: "./dist/theme.js",
  });
  expect(pkg.sideEffects).toEqual(["*.css"]);
  const { entries } = tokens;
  expect(entries).toContain("dist/theme.js");
  expect(entries).toContain("dist/theme.d.ts");

  const source = await Bun.file(join(tokens.dir, "dist/theme.js")).text();
  expect(js.scan(source).imports).toEqual([]);
});

const { version } = await Bun.file(join(root, "package.json")).json();
const trees = new Map<string, Set<string>>();
function inTree(ref: string, path: string) {
  if (!trees.has(ref)) {
    const tagged = run(["git", "tag", "--list", ref], root) === ref;
    const tree = releaseTree(ref, version, tagged);
    const files = run(["git", "ls-tree", "-rz", "--name-only", tree], root);
    trees.set(ref, new Set(files.split("\0")));
  }
  return trees.get(ref)?.has(path) ?? false;
}

describe.each(packages)("$pkg.name tarball", ({ dir, pkg, tarball, entries, read }) => {
  test("is named as the release asset consumers install", () => {
    expect(basename(tarball)).toBe(`${pkg.name.slice(1).replace("/", "-")}-${pkg.version}.tgz`);
  });

  test("ships only package.json, README.md, LICENSE and the files field", () => {
    const allowed = (e: string) =>
      e === "package.json" ||
      e === "README.md" ||
      e === "LICENSE" ||
      (pkg.files ?? []).some((f) => e === f || e.startsWith(`${f}/`));
    expect(entries.filter((e) => !allowed(e))).toEqual([]);
  });

  test("ships the current package README byte for byte", async () => {
    expect(entries).toContain("README.md");
    expect((await read("README.md")).equals(await Bun.file(join(dir, "README.md")).bytes())).toBe(
      true,
    );
  });

  test("ships the root license", async () => {
    const notice = Buffer.from(await Bun.file(join(root, "LICENSE")).arrayBuffer());
    checkLicense(entries.includes("LICENSE") ? await read("LICENSE") : undefined, notice);
  });

  test("resolves shipped Markdown and checks embedded sources", async () => {
    const names = (process.env.KBUI_PRIVATE_NAMES ?? "").split("\n").filter(Boolean);
    const paths = new Set(entries);
    for (const entry of paths) {
      if (/\.mdx?$/i.test(entry)) checkLinks(entry, (await read(entry)).toString(), paths, inTree);
      if (entry.endsWith(".map")) checkMap(entry, (await read(entry)).toString(), names);
    }
  });

  test("ships built output", () => {
    expect(entries.some((e) => e.startsWith("dist/"))).toBe(true);
  });
});

test("packed Chat manifests accept supported base versions and reject older peers", async () => {
  const consumer = join(out, "chat-consumer");
  const modules = join(consumer, "node_modules");
  for (const name of ["chat", "chat-core"]) {
    const packed = packages.find(({ pkg }) => pkg.name === `@kb.ui/${name}`);
    if (!packed) throw new Error(`Missing package: ${name}`);
    const { dir, tarball: archive } = packed;
    const target = join(modules, "@kb.ui", name);
    await mkdir(target, { recursive: true });
    run(["tar", "-xzf", archive, "--strip-components=1", "-C", target], dir);
  }
  // Prove @kb.ui/chat-core loads in Node with zero React or @kb.ui/react peers installed.
  run(
    [
      "node",
      "--input-type=module",
      "-e",
      `import * as core from "@kb.ui/chat-core";
       import { readFileSync } from "node:fs";
       for (const name of ["compareReviews", "assessEvidence", "summarizeReturn", "submitDecisionCommand", "createDraftController"]) {
         if (typeof core[name] !== "function") throw Error(name);
       }
       const css = import.meta.resolve("@kb.ui/chat-core/styles.css");
       if (!readFileSync(new URL(css)).length) throw Error("chat-core styles.css");`,
    ],
    consumer,
  );
  await Bun.write(
    join(modules, "react/package.json"),
    JSON.stringify({
      name: "react",
      version: "19.0.0",
      type: "module",
      exports: { ".": "./index.js", "./jsx-runtime": "./jsx-runtime.js" },
    }),
  );
  await Bun.write(
    join(modules, "react/index.js"),
    "export const useEffect = () => {}; export const useMemo = (fn) => fn(); export const useRef = (v) => ({ current: v });\n",
  );
  await Bun.write(
    join(modules, "react/jsx-runtime.js"),
    "export const jsx = () => null; export const jsxs = () => null; export const Fragment = Symbol('Fragment');\n",
  );
  await Bun.write(
    join(modules, "@kb.ui/react/package.json"),
    JSON.stringify({ name: "@kb.ui/react", version: "0.17.0", type: "module", main: "./index.js" }),
  );
  await Bun.write(join(modules, "@kb.ui/react/index.js"), "export const Button = () => null;\n");
  run(
    [
      "node",
      "--input-type=module",
      "-e",
      `import * as chat from "@kb.ui/chat";
       import * as core from "@kb.ui/chat-core";
       import { readFileSync } from "node:fs";
       if (typeof chat.ReturnHeader !== "function") throw Error("ReturnHeader");
       for (const name of ["compareReviews", "assessEvidence", "summarizeReturn"]) {
         if (chat[name] !== core[name]) throw Error(name);
       }
       const css = import.meta.resolve("@kb.ui/chat/styles.css");
       if (!readFileSync(new URL(css)).length) throw Error("chat styles.css");`,
    ],
    consumer,
  );
  const cli = join(root, "packages/react/dist/check-versions.js");
  for (const version of ["0.15.0", "0.17.0", "0.14.0"]) {
    await Bun.write(
      join(modules, "@kb.ui/react/package.json"),
      JSON.stringify({ name: "@kb.ui/react", version }),
    );
    const result = Bun.spawnSync(["node", cli, consumer]);
    if (version === "0.14.0") {
      expect(result.exitCode).toBe(1);
      expect(result.stderr.toString()).toContain("requires @kb.ui/react");
    } else {
      expect(result.exitCode).toBe(0);
      expect(result.stdout.toString()).toContain(version);
    }
  }
});

if (process.env.KBUI_CHECK_CONSUMER === "1") {
  test("install the inspected archives outside the workspace", async () => {
    const archive = (name: string) => {
      const item = packages.find(({ pkg }) => pkg.name === `@kb.ui/${name}`);
      if (!item) throw new Error(`Missing inspected archive for ${name}`);
      return join(out, basename(item.tarball));
    };
    const react = archive("react");
    const tokens = archive("tokens");
    const { checkConsumer } = await import("./check-consumer");
    await checkConsumer(root, { react, tokens });
    const destination = process.env.KBUI_RELEASE_DIR;
    if (!destination) return;
    const tag = process.env.KBUI_RELEASE_TAG;
    const files = tag
      ? (await releaseTargetsForTag(root, tag)).assetNames
      : [tokens, archive("css"), react].map((file) => basename(file));
    if (!files.length) throw new Error("No packages selected for release");
    await mkdir(destination);
    for (const file of files) await copyFile(join(out, file), join(destination, file));
  }, 120_000);
}
