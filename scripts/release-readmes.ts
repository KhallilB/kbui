import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

type Archive = { file: string; name: string; version: string; readme: string; integrity: string };
type Metadata = {
  name?: string;
  "dist-tags"?: { latest?: string };
  readme?: string;
  versions?: Record<string, { dist?: { integrity?: string } }>;
};
type Options = {
  fetch?: (url: string) => Promise<Response>;
  sleep?: (ms: number) => Promise<void>;
  attempts?: number;
  delay?: number;
  allowHistorical?: boolean;
};

export async function readArchives(directory: string): Promise<Archive[]> {
  const files = (await readdir(directory)).filter((file) => file.endsWith(".tgz")).sort();
  if (!files.length) throw new Error("No release archives to verify");
  return Promise.all(
    files.map(async (file) => {
      const path = join(directory, file);
      const extract = (entry: string) =>
        execFileSync("tar", ["-xOzf", path, `package/${entry}`], { encoding: "utf8" });
      const pkg = JSON.parse(extract("package.json"));
      const readme = extract("README.md");
      if (!pkg.name || !pkg.version || !readme.trim())
        throw new Error(`Incomplete release archive ${file}`);
      const integrity = `sha512-${createHash("sha512")
        .update(await readFile(path))
        .digest("base64")}`;
      return { file, name: pkg.name, version: pkg.version, readme, integrity };
    }),
  );
}

async function registry(name: string, request = fetchRegistry): Promise<Metadata> {
  const response = await request(`https://registry.npmjs.org/${encodeURIComponent(name)}`);
  if (response.status !== 200) throw new Error(`${name}: registry HTTP ${response.status}`);
  return (await response.json()) as Metadata;
}

function fetchRegistry(url: string) {
  return fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000) });
}

function checkIntegrity(archive: Archive, metadata: Metadata) {
  if (metadata.versions?.[archive.version]?.dist?.integrity !== archive.integrity)
    throw new Error(`${archive.name} integrity differs from release archive`);
}

// Inspect the whole train before permitting the first registry write.
async function pendingArchives(archives: Archive[]) {
  const files: string[] = [];
  for (const archive of archives) {
    if (archive.name.startsWith("@kbui/")) continue;
    const metadata = await registry(archive.name);
    const latest = metadata["dist-tags"]?.latest;
    const versions = metadata.versions;
    const integrity = latest && versions?.[latest]?.dist?.integrity;
    if (
      metadata.name !== archive.name ||
      !versions ||
      typeof latest !== "string" ||
      !/^\d+\.\d+\.\d+$/.test(latest) ||
      typeof integrity !== "string" ||
      !/^sha512-[A-Za-z0-9+/]{86}==$/.test(integrity)
    )
      throw new Error(`Incomplete registry metadata for ${archive.name}`);
    if (Object.hasOwn(versions, archive.version)) {
      checkIntegrity(archive, metadata);
      continue;
    }
    if (latest.localeCompare(archive.version, "en", { numeric: true }) > 0)
      throw new Error(
        `Refusing to move ${archive.name} latest from ${latest} to ${archive.version}`,
      );
    files.push(archive.file);
  }
  return files;
}

export async function verifyPublication(archives: Archive[], options: Options = {}): Promise<void> {
  const sleep =
    options.sleep ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  const attempts = options.attempts ?? 20;
  const delay = options.delay ?? 15_000;
  for (const archive of archives) {
    // Legacy scope remains on GitHub; no npm version exists to verify.
    if (archive.name.startsWith("@kbui/")) continue;
    let failure: unknown;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        const metadata = await registry(archive.name, options.fetch);
        if (!metadata.versions?.[archive.version])
          throw new Error(`${archive.name}@${archive.version} missing from registry`);
        checkIntegrity(archive, metadata);
        const latest = metadata["dist-tags"]?.latest;
        if (latest !== archive.version && !options.allowHistorical)
          throw new Error(`${archive.name} latest is ${latest}, expected ${archive.version}`);
        // Historical recovery must not compare an old README with a newer release's page.
        if (latest === archive.version && metadata.readme !== archive.readme)
          throw new Error(`${archive.name} registry README differs from release archive`);
        console.log(
          `${archive.name}@${archive.version}: README and archive integrity verified${latest === archive.version ? " (latest)" : " (historical archive)"}`,
        );
        failure = undefined;
        break;
      } catch (error) {
        failure = error;
        if (attempt < attempts) await sleep(delay);
      }
    }
    if (failure) throw failure;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const archives = await readArchives(resolve(process.argv[2] ?? "release"));
  if (process.argv[3] === "--pending") console.log((await pendingArchives(archives)).join("\n"));
  else
    await verifyPublication(archives, { allowHistorical: process.env.ALLOW_HISTORICAL === "true" });
}
