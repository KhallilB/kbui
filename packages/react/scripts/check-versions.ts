import { realpathSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import satisfies from "semver/functions/satisfies.js";

// Inspect installed manifests: URL pins alone cannot prove resolved package versions.
export async function checkVersions(root: string): Promise<string> {
  const scope = join(root, "node_modules", "@kb.ui");
  const names = await readdir(scope);
  // css and tokens are optional; @kb.ui/react carries the stylesheet.
  if (!names.includes("react")) throw new Error("Missing @kb.ui/react");
  const versions = await Promise.all(
    names.map(async (name) => ({
      name,
      pkg: await manifest(join(scope, name, "package.json"), `@kb.ui/${name}`),
    })),
  );
  const base = versions.filter(({ name }) => ["react", "css", "tokens"].includes(name));
  const version = base.find(({ name }) => name === "react")?.pkg.version;
  if (!version || base.some(({ pkg }) => pkg.version !== version))
    throw new Error(
      `Mixed KBUI versions: ${base.map(({ name, pkg }) => `@kb.ui/${name}@${pkg.version}`).join(", ")}`,
    );
  const chat = versions.find(({ name }) => name === "chat")?.pkg;
  if (chat) {
    const peers = "peerDependencies" in chat ? chat.peerDependencies : undefined;
    const deps = "dependencies" in chat ? chat.dependencies : undefined;
    const dir = realpathSync(join(scope, "chat"));
    requireRange("@kb.ui/react", version, peers);
    requireRange("@kb.ui/react", await installed(dir, "@kb.ui/react"), peers);
    requireRange("react", await installed(dir, "react"), peers);
    requireRange("@kb.ui/chat-core", await installed(dir, "@kb.ui/chat-core"), deps);
  }
  return version;
}

async function manifest(path: string, name: string) {
  const pkg: unknown = JSON.parse(await readFile(path, "utf8"));
  if (
    typeof pkg !== "object" ||
    pkg === null ||
    !("name" in pkg) ||
    pkg.name !== name ||
    !("version" in pkg) ||
    typeof pkg.version !== "string" ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(
      pkg.version,
    )
  ) {
    throw new Error(`Invalid KBUI manifest: ${name}`);
  }
  return { ...pkg, version: pkg.version };
}

async function installed(start: string, name: string) {
  for (let dir = start; ; dir = dirname(dir)) {
    try {
      return (await manifest(join(dir, "node_modules", name, "package.json"), name)).version;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    if (dir === dirname(dir)) throw new Error(`Missing ${name}`);
  }
}

function requireRange(name: string, version: string, dependencies: unknown) {
  const range = (dependencies as Record<string, unknown> | undefined)?.[name];
  if (typeof range !== "string" || !range.trim())
    throw new Error(`Invalid KBUI manifest: @kb.ui/chat must declare ${name}`);
  if (!satisfies(version, range))
    throw new Error(`@kb.ui/chat requires ${name} ${range}, installed ${version}`);
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  try {
    console.log(
      `KBUI ${await checkVersions(resolve(process.argv[2] ?? process.cwd()))}: synchronized`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
