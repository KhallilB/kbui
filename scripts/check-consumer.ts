import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";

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
    await checkBase(
      root,
      join(temporary, "full"),
      [...minimal, await pack("css"), core, chat],
      `file:../${basename(core)}`,
    );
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
