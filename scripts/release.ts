import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

type Manifest = {
  name: string;
  version?: string;
  private?: boolean;
  files?: string[];
  dependencies?: Record<string, string>;
};
type ExtraFile = { type?: string; path?: string; jsonpath?: string };
type PackageConfig = {
  "extra-files"?: ExtraFile[];
  "exclude-paths"?: string[];
  component?: string;
  "include-component-in-tag"?: boolean;
};

export type ReleaseTrain = {
  path: string;
  tag_name: string;
  version: string;
  is_root: boolean;
};

export type ReleaseTarget = {
  path: string;
  tag: string;
  version: string;
  isRoot: boolean;
  packageDirs: string[];
  assetNames: string[];
};

export type InstallAsset = {
  tag: string;
  asset: string;
};

const readJson = async <T>(file: string): Promise<T> => JSON.parse(await readFile(file, "utf8"));

const exists = (file: string) => Bun.file(file).exists();

/** Non-private workspaces under packages/: the ones that ship a release tarball. */
export async function publishedPackages(root: string) {
  const found: { path: string; pkg: Manifest }[] = [];
  for (const dir of (await readdir(join(root, "packages"))).sort()) {
    const path = `packages/${dir}/package.json`;
    if (!(await exists(join(root, path)))) continue;
    const pkg = await readJson<Manifest>(join(root, path));
    if (!pkg.private) found.push({ path, pkg });
  }
  return found;
}

function documentationProblems(path: string, content: string, version: string | undefined) {
  const problems: string[] = [];
  const blocks = [
    ...content.matchAll(/x-release-please-start-version[^\n]*\n([\s\S]*?)x-release-please-end/g),
  ];
  if (!blocks.length) {
    return [`${path} has no release-version block`];
  }
  if (
    blocks.length !== (content.match(/x-release-please-start-version/g) ?? []).length ||
    blocks.length !== (content.match(/x-release-please-end/g) ?? []).length
  ) {
    return [`${path} has malformed release-version blocks`];
  }
  const documented = new Set<string>();
  let multiple = false;
  for (const block of blocks) {
    for (const line of (block[1] ?? "").split("\n")) {
      const versions = line.match(/\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?/g) ?? [];
      if (versions.length > 1) multiple = true;
      for (const value of versions) documented.add(value);
    }
  }
  // Generic updater replaces one version per line; URLs reuse a shell variable.
  if (multiple)
    problems.push(`${path} has multiple versions on one managed line; use a version variable`);
  if (!documented.size) problems.push(`${path} has no version in its managed blocks`);
  for (const value of documented)
    if (value !== version) problems.push(`${path} documents ${value}, root is ${version}`);
  return problems;
}

/** Lists every way the repository breaks lockstep releases; empty means releasable. */
export async function releaseProblems(root: string): Promise<string[]> {
  const problems: string[] = [];
  const { version } = await readJson<Manifest>(join(root, "package.json"));
  const manifest = await readJson<Record<string, string>>(
    join(root, ".release-please-manifest.json"),
  );
  if (manifest["."] !== version) {
    problems.push(`.release-please-manifest.json is ${manifest["."]}, root is ${version}`);
  }

  const config = await readJson<{
    "separate-pull-requests"?: boolean;
    "always-update"?: boolean;
    packages: Record<string, PackageConfig>;
  }>(join(root, "release-please-config.json"));
  // Without these, trains share one release PR, or conflict in the manifest once one merges.
  if (Object.keys(config.packages).length > 1) {
    for (const key of ["separate-pull-requests", "always-update"] as const) {
      if (config[key] !== true) {
        problems.push(
          `release-please-config.json has independent trains and must set ${key}: true`,
        );
      }
    }
  }
  const rootConfig = config.packages["."];
  const extraFiles = rootConfig?.["extra-files"] ?? [];
  const excluded = new Set(rootConfig?.["exclude-paths"] ?? []);
  // An entry that bumps any other field leaves the package version behind.
  const bumped = new Set(
    extraFiles.filter((f) => f.type === "json" && f.jsonpath === "$.version").map((f) => f.path),
  );

  for (const { path, pkg } of await publishedPackages(root)) {
    const dir = path.replace(/\/package\.json$/, "");
    const pkgConfig = config.packages[dir];
    if (pkgConfig) {
      if (!excluded.has(dir)) {
        problems.push(`${pkg.name} is an independent train but missing from root exclude-paths`);
      }
      if (manifest[dir] !== pkg.version) {
        problems.push(
          `.release-please-manifest.json ${dir} is ${manifest[dir]}, package is ${pkg.version}`,
        );
      }
      if (bumped.has(path)) {
        problems.push(`${pkg.name} is an independent train and must not be in root extra-files`);
      }
      if (!pkgConfig.component?.trim()) {
        problems.push(`${pkg.name} is an independent train and must set component`);
      }
      if (pkgConfig["include-component-in-tag"] !== true) {
        problems.push(
          `${pkg.name} is an independent train and must set include-component-in-tag: true`,
        );
      }
      continue;
    }
    if (pkg.version !== version) {
      problems.push(
        `${pkg.name} is ${pkg.version}, root is ${version}: packages release in lockstep`,
      );
    }
    if (!bumped.has(path)) {
      problems.push(`${pkg.name} has no extra-files entry in release-please-config.json`);
    }
  }

  for (const { path, type } of extraFiles) {
    if (!path || !(await exists(join(root, path)))) {
      problems.push(`release-please-config.json extra-files points at missing ${path}`);
      continue;
    }
    if (type !== "generic") continue;
    const content = await readFile(join(root, path), "utf8");
    problems.push(...documentationProblems(path, content, version));
  }
  return problems;
}

const tarballName = (pkgName: string, version: string) =>
  `${pkgName.replace(/^@/, "").replace("/", "-")}-${version}.tgz`;

/** Resolves which package dirs and tarball names belong to a root or component release tag. */
export async function releaseTargetsForTag(root: string, tag: string): Promise<ReleaseTarget> {
  const config = await readJson<{ packages: Record<string, PackageConfig> }>(
    join(root, "release-please-config.json"),
  );
  const packages = await publishedPackages(root);

  const rootMatch = tag.match(/^v(\d+\.\d+\.\d+)$/);
  if (rootMatch) {
    const version = rootMatch[1] ?? "";
    const lockstep = packages.filter(
      ({ path }) => !(path.replace(/\/package\.json$/, "") in config.packages),
    );
    return {
      path: ".",
      tag,
      version,
      isRoot: true,
      packageDirs: lockstep.map(({ path }) => path.replace(/\/package\.json$/, "")),
      assetNames: lockstep.map(({ pkg }) => tarballName(pkg.name, version)),
    };
  }

  for (const [dir, pkgConfig] of Object.entries(config.packages)) {
    if (dir === "." || pkgConfig["include-component-in-tag"] !== true || !pkgConfig.component)
      continue;
    const prefix = `${pkgConfig.component}-v`;
    if (!tag.startsWith(prefix)) continue;
    const version = tag.slice(prefix.length);
    if (!/^\d+\.\d+\.\d+$/.test(version)) break;
    const found = packages.find(({ path }) => path === `${dir}/package.json`);
    if (!found) throw new Error(`Release tag ${tag} maps to missing package ${dir}`);
    return {
      path: dir,
      tag,
      version,
      isRoot: false,
      packageDirs: [dir],
      assetNames: [tarballName(found.pkg.name, version)],
    };
  }

  throw new Error(`Unsupported release tag ${tag}`);
}

/** Collects root and path-prefixed releases emitted by googleapis/release-please-action@v4. */
export function collectReleasedTrains(outputs: Record<string, string | undefined>): ReleaseTrain[] {
  const paths: string[] = outputs.paths_released ? JSON.parse(outputs.paths_released) : [];
  const trains: ReleaseTrain[] = [];
  for (const path of paths) {
    const prefix = path === "." ? "" : `${path}--`;
    if (outputs[`${prefix}release_created`] !== "true") continue;
    const tag_name = outputs[`${prefix}tag_name`];
    const version = outputs[`${prefix}version`];
    if (!tag_name || !version) continue;
    trains.push({ path, tag_name, version, is_root: path === "." });
  }
  return trains;
}

/** Resolves GitHub Release tarballs needed to install a component release, including workspace deps. */
export async function installAssetsForTag(root: string, tag: string): Promise<InstallAsset[]> {
  const target = await releaseTargetsForTag(root, tag);
  if (target.isRoot) {
    return target.assetNames.map((asset) => ({ tag: target.tag, asset }));
  }
  const config = await readJson<{ packages: Record<string, PackageConfig> }>(
    join(root, "release-please-config.json"),
  );
  const packages = await publishedPackages(root);
  const byName = new Map(
    packages.map(({ path, pkg }) => [pkg.name, { dir: path.replace(/\/package\.json$/, ""), pkg }]),
  );
  const selfDir = target.packageDirs[0];
  const self = packages.find(({ path }) => path === `${selfDir}/package.json`);
  const assets: InstallAsset[] = [];

  for (const depName of Object.keys(self?.pkg.dependencies ?? {}).sort()) {
    const dep = byName.get(depName);
    if (!dep?.pkg.version) continue;
    const depConfig = config.packages[dep.dir];
    const depTag =
      depConfig?.["include-component-in-tag"] === true && depConfig.component
        ? `${depConfig.component}-v${dep.pkg.version}`
        : `v${dep.pkg.version}`;
    assets.push({ tag: depTag, asset: tarballName(dep.pkg.name, dep.pkg.version) });
  }

  for (const asset of target.assetNames) {
    assets.push({ tag: target.tag, asset });
  }
  return assets;
}

if (import.meta.main) {
  const [flag, tag] = process.argv.slice(2);
  if (!tag || (flag !== "--pack-dirs" && flag !== "--asset-names" && flag !== "--install-assets")) {
    console.error(
      "Usage: bun scripts/release.ts <--pack-dirs|--asset-names|--install-assets> <tag>",
    );
    process.exit(1);
  }
  const repoRoot = join(import.meta.dir, "..");
  if (flag === "--install-assets") {
    for (const { tag: assetTag, asset } of await installAssetsForTag(repoRoot, tag)) {
      console.log(`${assetTag}/${asset}`);
    }
  } else {
    const target = await releaseTargetsForTag(repoRoot, tag);
    const items = flag === "--pack-dirs" ? target.packageDirs : target.assetNames;
    for (const item of items) console.log(item);
  }
}
