import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";

export function nextPrereleaseVersion(stable: string, histories: string[][]) {
  const parts = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(stable);
  if (!parts?.[2] || histories.length !== 3)
    throw new Error("Expected stable version and three histories");
  const prefix = `${parts[1]}.${BigInt(parts[2]) + 1n}.0-next.`;
  let suffix = 0n;
  for (const versions of histories) {
    if (!Array.isArray(versions)) throw new Error("Missing npm versions");
    for (const version of versions) {
      if (!version.startsWith(prefix)) continue;
      const n = version.slice(prefix.length);
      if (/^\d+$/.test(n) && BigInt(n) >= suffix) suffix = BigInt(n) + 1n;
    }
  }
  const candidate = prefix + suffix;
  if (histories.flat().some((v) => Bun.semver.order(v, candidate) >= 0)) {
    throw new Error("Registry has reached a newer release line");
  }
  return candidate;
}

type ManifestReader = (path: string) => {
  version?: string;
  workspaces?: Bun.BunLockFile["workspaces"];
  packages?: Bun.BunLockFile["packages"];
  [key: string]: unknown;
};

const ignoredWorkspaces = new Set(["apps/storybook", "packages/chat-core", "packages/chat"]);

function buildLock({ workspaces = {}, packages = {}, ...shared }: ReturnType<ManifestReader>) {
  const story = new Set<string>();
  const build = new Set<string>();
  function visit(meta: Bun.BunLockFileBasePackageInfo, parents: string[], seen: Set<string>) {
    for (const field of [
      "dependencies",
      "devDependencies",
      "optionalDependencies",
      "peerDependencies",
    ] as const) {
      for (const name of Object.keys(meta[field] ?? {})) {
        // Bun stores nested resolutions under the nearest parent that overrides the root.
        const key =
          parents.map((parent) => `${parent}/${name}`).find((id) => Object.hasOwn(packages, id)) ??
          name;
        const entry = packages[key];
        if (!entry || seen.has(key)) continue;
        seen.add(key);
        // Only npm entries store a registry before the dependency metadata.
        const deps = typeof entry[1] === "string" ? entry[2] : entry[1];
        if (deps && typeof deps === "object") {
          visit(deps, [key, ...parents.filter((p) => key.startsWith(`${p}/`))], seen);
        }
      }
    }
  }
  for (const [path, workspace] of Object.entries(workspaces)) {
    const seen = ignoredWorkspaces.has(path) ? story : build;
    const name = workspace.name;
    if (name) seen.add(name);
    visit(workspace, name ? [name] : [], seen);
  }
  return {
    ...shared,
    packages: Object.fromEntries(
      Object.entries(packages).filter(([key]) => !story.has(key) || build.has(key)),
    ),
    workspaces: Object.fromEntries(
      Object.entries(workspaces)
        .filter(([name]) => !ignoredWorkspaces.has(name))
        .map(([name, workspace]) => [name, { ...workspace, version: undefined }]),
    ),
  };
}

export function hasPackageChange(paths: string[], before: ManifestReader, after: ManifestReader) {
  return paths.some((path) => {
    if (path === "bun.lock")
      return !isDeepStrictEqual(buildLock(before(path)), buildLock(after(path)));
    if (path === "tsconfig.base.json") return true;
    if (path.startsWith("packages/chat-core/") || path.startsWith("packages/chat/")) return false;
    if (
      path.startsWith("packages/react/src/") &&
      (path.startsWith("packages/react/src/protocol/") || /\.card\.ts$|\.placement\./.test(path))
    )
      return false;
    if (
      (path !== "package.json" && !path.startsWith("packages/")) ||
      /\/docs\/|\.md$|\.(stories|test)\./.test(path)
    )
      return false;
    if (path !== "package.json" && !path.endsWith("/package.json")) return true;
    return !isDeepStrictEqual(
      { ...before(path), version: undefined },
      { ...after(path), version: undefined },
    );
  });
}

const run = (cmd: string, ...args: string[]) =>
  execFileSync(cmd, args, { encoding: "utf8" }).trim();

if (import.meta.main) {
  const [command, from, to] = Bun.argv.slice(2);
  if (command === "changed" && from && to) {
    const manifest = (ref: string) => (path: string) =>
      Bun.JSONC.parse(run("git", "show", `${ref}:${path}`)) as ReturnType<ManifestReader>;
    const inputs = ["bun.lock", "tsconfig.base.json", "package.json"];
    const paths = run(
      "git",
      "diff",
      "--name-only",
      "-z",
      from,
      to,
      "--",
      "packages",
      ...inputs,
    ).split("\0");
    console.log(hasPackageChange(paths, manifest(from), manifest(to)));
  } else if (command === "allocate") {
    const registry = ["tokens", "css", "react"].map((pkg) =>
      JSON.parse(
        run("npm", "view", `@kb.ui/${pkg}`, "versions", "dist-tags", "--json", "--prefer-online"),
      ),
    );
    const { version } = JSON.parse(run("git", "show", "HEAD:packages/tokens/package.json"));
    const candidate = nextPrereleaseVersion(
      version,
      registry.map((entry) => entry.versions),
    );
    for (const entry of registry) {
      const next = entry["dist-tags"].next;
      if (next && Bun.semver.order(next, candidate) >= 0)
        throw new Error("Refusing to regress next");
    }
    console.log(candidate);
  } else throw new Error("Expected changed <from> <to> or allocate");
}
