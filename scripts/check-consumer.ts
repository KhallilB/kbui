import { access, cp, mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";

import { checkChatCssAbsence, isChatPath } from "./package-content";
import { installAssetsForTag, releaseTargetsForTag } from "./release";

async function run(command: string[], cwd: string, capture = false): Promise<string> {
  console.log(`$ ${command.join(" ")}`);
  const child = Bun.spawn(command, { cwd, stdout: "pipe", stderr: "inherit" });
  const output = await new Response(child.stdout).text();
  if (!capture) process.stdout.write(output);
  const status = await child.exited;
  if (status !== 0) throw new Error(`Consumer check failed (${status}): ${command.join(" ")}`);
  return output.trim();
}

const repo = resolve(import.meta.dir, "..");

async function checkBase(root: string, cwd: string, assets: string[], core?: string) {
  await cp(join(root, ".github/consumer"), cwd, { recursive: true });
  if (core) {
    const manifest = Bun.file(join(cwd, "package.json"));
    const pkg = await manifest.json();
    pkg.overrides = { "@kb.ui/chat-core": core };
    await Bun.write(manifest, JSON.stringify(pkg));
  }
  await run(["bun", "add", ...assets], cwd);
  await run(["bun", "install", "--frozen-lockfile"], cwd);
  const { name } = await Bun.file(join(root, "packages/react/package.json")).json();
  await run([core ? "node" : "bun", `node_modules/${name}/dist/check-versions.js`], cwd);
  await run(["bunx", "--no-install", "tsc", "-p", core ? "full.json" : "."], cwd);
  const styles =
    assets.length > 2
      ? (await readdir(join(root, "packages/css/src/components"))).filter((file) =>
          file.endsWith(".css"),
        )
      : [];
  await run(["bun", "smoke.ts", ...styles], cwd);
  if (core) await run(["bun", "full.ts"], cwd);
  else await checkNoChatInstalled(cwd);
}

const pathExists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

export async function checkNoChatInstalled(cwd: string) {
  const scopeDir = join(cwd, "node_modules/@kb.ui");
  const reactDir = join(scopeDir, "react");
  if (!(await pathExists(reactDir))) throw new Error("Missing @kb.ui/react");
  for (const name of await readdir(scopeDir)) {
    if (name === "chat" || name === "chat-core")
      throw new Error(`Unexpected chat package in @kb.ui/react-only consumer: @kb.ui/${name}`);
  }
  const distDir = join(reactDir, "dist");
  if (!(await pathExists(distDir))) return;
  for (const entry of await readdir(distDir, { recursive: true })) {
    const normalized = entry.replaceAll("\\", "/");
    if (isChatPath(normalized))
      throw new Error(`Unexpected chat asset in @kb.ui/react-only consumer: ${normalized}`);
    if (normalized.endsWith(".css"))
      checkChatCssAbsence(normalized, await readFile(join(distDir, entry), "utf8"));
  }
}

export async function checkNoReactInstalled(cwd: string) {
  for (const pkg of ["react", "react-dom", "@kb.ui/react", "@kb.ui/chat"]) {
    if (await pathExists(join(cwd, "node_modules", pkg)))
      throw new Error(`Unexpected ${pkg} in standalone @kb.ui/chat-core consumer`);
  }
}

export function peerReactTargets(currentReactVersion: string, packedReactTarball: string) {
  return [
    { label: "0.15.x", prefix: "0.15.", spec: "@kb.ui/react@0.15.0" },
    {
      label: "0.17.x",
      prefix: "0.17.",
      spec: currentReactVersion.startsWith("0.17.") ? packedReactTarball : "@kb.ui/react@0.17.0",
    },
  ];
}

async function checkChatCoreStandalone(cwd: string, core: string) {
  await mkdir(cwd, { recursive: true });
  await Bun.write(
    join(cwd, "package.json"),
    JSON.stringify({ name: "kbui-chat-core-consumer", private: true, type: "module" }),
  );
  await run(["bun", "add", core], cwd);
  await run(["bun", "install", "--frozen-lockfile"], cwd);
  await checkNoReactInstalled(cwd);
  await run(
    [
      "node",
      "--input-type=module",
      "-e",
      `import { assessEvidence, compareReviews, createDraftController, summarizeReturn } from "@kb.ui/chat-core";
       import { readFileSync } from "node:fs";
       if (assessEvidence([{ id: "c1", name: "tests", source: "ci", outcome: "passed", coveredRevision: "r1", checkedAt: "2026-01-01T00:00:00Z" }], "r1")[0]?.freshness !== "fresh") throw Error("freshness");
       if (compareReviews("r1", "r2").drift.status !== "drifted") throw Error("drift");
       if (!summarizeReturn({ revision: "r1", pendingDecisions: [], updates: [] }, { revision: "r2", pendingDecisions: [], updates: [] })?.revisionChanged) throw Error("return");
       if (createDraftController({ text: "hi" }).getSnapshot().text !== "hi") throw Error("draft");
       if (!readFileSync(new URL(import.meta.resolve("@kb.ui/chat-core/styles.css"))).length) throw Error("styles");`,
    ],
    cwd,
  );
}

async function checkChatPeer(
  root: string,
  cwd: string,
  target: ReturnType<typeof peerReactTargets>[number],
  core: string,
  chat: string,
) {
  await mkdir(cwd, { recursive: true });
  const base = (await Bun.file(join(root, ".github/consumer/package.json")).json()) as {
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  await Bun.write(
    join(cwd, "package.json"),
    JSON.stringify({
      name: `kbui-chat-peer-${target.label.replaceAll(".", "-")}`,
      private: true,
      type: "module",
      dependencies: base.dependencies,
      devDependencies: {
        ...base.devDependencies,
        "@types/react-dom": base.devDependencies["@types/react"],
      },
      overrides: { "@kb.ui/chat-core": `file:../${basename(core)}` },
    }),
  );
  await run(["bun", "add", target.spec, core, chat], cwd);
  await run(["bun", "install", "--frozen-lockfile"], cwd);
  const { version } = (await Bun.file(
    join(cwd, "node_modules/@kb.ui/react/package.json"),
  ).json()) as { version: string };
  if (!version.startsWith(target.prefix))
    throw new Error(`Expected @kb.ui/react ${target.label}, installed ${version}`);
  await run(["node", join(root, "packages/react/dist/check-versions.js"), cwd], cwd);
  await cp(join(root, ".github/consumer/css.d.ts"), join(cwd, "css.d.ts"));
  await cp(join(root, ".github/consumer/tsconfig.json"), join(cwd, "tsconfig.json"));
  await Bun.write(
    join(cwd, "app.tsx"),
    `import "@kb.ui/react/styles.css";
import "@kb.ui/chat/styles.css";
import { ReturnHeader, ReviewCard } from "@kb.ui/chat";
import { renderToStaticMarkup } from "react-dom/server";
const html = renderToStaticMarkup(
  <div>
    <ReturnHeader lastSeen={{ revision: "r1", pendingDecisions: [], updates: [] }} current={{ revision: "r2", pendingDecisions: [], updates: [] }} />
    <ReviewCard title="Peer check" baseRevision="r1" currentRevision="r1" onApprove={() => {}} />
  </div>,
);
if (!html.includes("Peer check") || !html.includes("kb-button")) throw Error("chat peer render failed");
`,
  );
  await run(["bunx", "--no-install", "tsc", "-p", "."], cwd);
  await run(["bun", "build", "app.tsx", "--outdir=dist", "--target=browser"], cwd);
  await run(["bun", "app.tsx"], cwd);
}

type LockedPackage = { version?: string; resolved?: string; dependencies?: Record<string, string> };

export function checkChatLock(packages: Record<string, LockedPackage>, assets: string[]) {
  const chat = packages["node_modules/@kb.ui/chat"];
  const core = packages["node_modules/@kb.ui/chat-core"];
  if (
    !core?.version ||
    !chat?.resolved ||
    !core.resolved ||
    chat.dependencies?.["@kb.ui/chat-core"] !== core.version ||
    core.resolved !== assets[0] ||
    chat.resolved !== assets[1] ||
    packages["node_modules/@kb.ui/chat/node_modules/@kb.ui/chat-core"]
  )
    throw new Error("Chat must use the exact chat-core release tarball");
}

async function checkRelease(cwd: string, tag: string, base: string, source = repo) {
  const target = await releaseTargetsForTag(source, tag);
  const assets = (await installAssetsForTag(source, tag)).map(
    (item) => `${base}/${item.tag}/${item.asset}`,
  );
  if (target.isRoot) return checkBase(source, cwd, assets);
  const { name } = await Bun.file(join(source, target.path, "package.json")).json();
  await Bun.write(join(cwd, "package.json"), JSON.stringify({ private: true }));
  await run(["npm", "install", "--no-audit", "--no-fund", ...assets], cwd);
  if (name === "@kb.ui/chat") {
    const lock = await Bun.file(join(cwd, "package-lock.json")).json();
    checkChatLock(lock.packages, assets);
  }
  await run(["npm", "ls", "--all"], cwd);
  await run(["node", "--input-type=module", "-e", "await import(process.argv[1])", name], cwd);
}

async function checkChatUrls(cwd: string, core: string, chat: string) {
  const { version } = await Bun.file(join(repo, "packages/chat/package.json")).json();
  const archives = new Map([core, chat].map((file) => [basename(file), file]));
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const archive = archives.get(basename(new URL(request.url).pathname));
      return archive ? new Response(Bun.file(archive)) : new Response(null, { status: 404 });
    },
  });
  try {
    await checkRelease(cwd, `chat-v${version}`, server.url.origin);
  } finally {
    server.stop(true);
  }
}

export async function checkConsumer(
  [mode, argument, base, source]: string[] = [],
  archives?: ReadonlyMap<string, string>,
) {
  const temporary = await mkdtemp(join(tmpdir(), "kbui-consumer-"));
  try {
    if (mode === "--release") {
      if (!argument || !base) throw new Error("Expected --release <tag> <download URL>");
      return await checkRelease(temporary, argument, base, source);
    }
    const root = mode === "--root-only" ? (argument ?? repo) : repo;
    const pack = async (dir: string) => {
      if (archives) {
        const archive = archives.get(dir);
        if (!archive) throw new Error(`Missing inspected package: ${dir}`);
        const target = join(temporary, basename(archive));
        await cp(archive, target);
        return target;
      }
      return run(
        ["bun", "pm", "pack", "--quiet", "--destination", temporary],
        join(root, "packages", dir),
        true,
      );
    };
    const minimal = [await pack("react"), await pack("tokens")];
    await checkBase(root, join(temporary, "consumer"), minimal);
    if (mode === "--root-only") return;
    const core = await pack("chat-core");
    const chat = await pack("chat");
    await checkChatCoreStandalone(join(temporary, "chat-core"), core);
    await checkBase(
      root,
      join(temporary, "full"),
      [...minimal, await pack("css"), core, chat],
      `file:../${basename(core)}`,
    );
    const { version: reactVersion } = (await Bun.file(
      join(root, "packages/react/package.json"),
    ).json()) as { version: string };
    const reactTarball = minimal[0];
    if (!reactTarball) throw new Error("Missing packed @kb.ui/react tarball");
    for (const target of peerReactTargets(reactVersion, reactTarball)) {
      await checkChatPeer(root, join(temporary, `chat-peer-${target.label}`), target, core, chat);
    }
    await checkChatUrls(join(temporary, "release"), core, chat);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  await checkConsumer(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
