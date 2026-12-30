import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";

import { publicCopyIssues } from "./public-copy";

const entries = [
  "index.html",
  "setup/index.html",
  "setup/themes/index.html",
  "compare/index.html",
  "components/index.html",
  "components/qa/index.html",
  "examples/index.html",
  "recipes/index.html",
  "changelog/index.html",
  "playground/index.html",
  "storybook/index.html",
  "storybook/iframe.html",
  "storybook/index.json",
];

const storyFiles = [
  /^storybook\/(?:project\.json|vite-inject-mocker-entry\.js)$/,
  /^storybook\/(?:sb-common-assets\/)?(?:favicon(?:-wrapper)?\.svg|nunito-sans-(?:regular|bold|italic|bold-italic)\.woff2)$/,
  /^storybook\/sb-manager\/(?:globals|globals-runtime|manager-stores|runtime)\.js$/,
  /^storybook\/sb-addons\/(?:storybook-core-server-presets|docs|a11y|vitest|storybook)-\d+\/(?:common-)?manager-bundle\.js$/,
];
const asset = /^(?:storybook\/)?assets\/[\w-][\w.-]*-[\w-]{8}\.(?:js|css|svg)$/;
const catalog = JSON.parse(
  readFileSync(join(import.meta.dir, "../apps/storybook/site/public/media/catalog.json"), "utf8"),
);
const media = new Set([
  "media/catalog.json",
  ...catalog.assets.map(({ src }: { src: string }) => `media/${src}`),
]);

function files(root: string, prefix = ""): string[] {
  if (!lstatSync(root).isDirectory()) throw new Error("Expected a site directory");
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const path = prefix + entry.name;
    if (entry.isDirectory()) {
      const nested = files(join(root, entry.name), `${path}/`);
      if (nested.length || entries.some((entry) => entry.startsWith(`${path}/`))) return nested;
    }
    if (!entry.isFile()) throw new Error(`Unexpected site entry: ${path}`);
    return [path];
  });
}

function privateNames() {
  return (process.env.KBUI_PRIVATE_NAMES ?? "").split("\n").filter(Boolean);
}

function checkContent(path: string, data: Buffer, names: string[]) {
  let text = data.toString().replaceAll("\\/", "/");
  // The bundled changelog preserves the retired showcase entry from 650b343.
  if (/^assets\/main-[\w-]{8}\.js$/.test(path))
    text = text.replace(
      /([`"'])Add the faceted skin fixture and the control\x20room showcase\1/,
      "",
    );
  if (
    publicCopyIssues(text, names).length ||
    /-----BEGIN [A-Z ]*PRIVATE KEY-----|\.internal[\\/]|[a-zA-Z]:[\\/]+Users[\\/]|\bgithub_pat_[A-Za-z0-9_]{20,}/.test(
      text,
    )
  )
    throw new Error(`Sensitive site content: ${path}`);
  if (path === "storybook/index.json") {
    type Story = { title?: string; importPath: string; storiesImports?: string[] };
    const stories = Object.values<Story>(JSON.parse(text).entries);
    const source =
      /^(?:\.\/(?:recipes|themes)\/|\.\.\/\.\.\/packages\/react\/src\/)[\w/-]+(?:\.[\w-]+)*\.stories\.tsx$/;
    const docs = /^\.\/docs\/[\w/-]+\.mdx$/;
    if (
      !stories.length ||
      stories.some(
        ({ title, importPath, storiesImports = [] }) =>
          /^(Site|Showcase|Validation)\//.test(title ?? "") ||
          (!docs.test(importPath) && !source.test(importPath)) ||
          !Array.isArray(storiesImports) ||
          storiesImports.some((path) => !source.test(path)),
      )
    )
      throw new Error("Unexpected story source");
  }
}

function validate(root: string, preview = false) {
  const names = privateNames();
  const paths = files(root);
  const seen = new Set<string>();
  for (const file of paths) {
    const path = preview ? `storybook/${file}` : file;
    if (
      !entries.includes(path) &&
      !asset.test(path) &&
      !media.has(path.replace(/^storybook\//, "")) &&
      !storyFiles.some((pattern) => pattern.test(path))
    )
      throw new Error(`Unexpected site file: ${path}`);
    checkContent(path, readFileSync(join(root, file)), names);
    seen.add(path);
  }
  for (const entry of entries)
    if ((!preview || entry.startsWith("storybook/")) && !seen.has(entry))
      throw new Error(`Missing site entry: ${entry}`);
  return paths;
}

export function checkProduction(output: string, site: string) {
  const prefix = "v0/workers/default/assets/";
  const expected = new Set(files(output));
  for (const file of validate(site)) {
    const path = prefix + file;
    if (
      !expected.delete(path) ||
      !readFileSync(join(output, path)).equals(readFileSync(join(site, file)))
    )
      throw new Error(`Mismatched production asset: ${file}`);
  }
  for (const config of ["v0/config.json", "v0/workers/default/worker.config.json"]) {
    if (!expected.delete(config)) throw new Error("Missing deployment config");
    checkContent(config, readFileSync(join(output, config)), privateNames());
  }
  if (expected.size) throw new Error("Unexpected production files");
}

function canonical(path: string): string {
  if (existsSync(path)) return realpathSync(path);
  return join(canonical(dirname(path)), basename(path));
}

export function stageSite(source: string, destination: string, revision?: string): void {
  const from = resolve(source);
  const to = resolve(destination);
  const outside = (path: string) => path === ".." || path.startsWith("../") || isAbsolute(path);
  const a = canonical(from);
  const b = canonical(to);
  if (!outside(relative(a, b)) || !outside(relative(b, a)))
    throw new Error("Staging destination overlaps source");
  validate(from);
  if (revision !== undefined && !/^[a-f0-9]{40}$/.test(revision))
    throw new Error("Invalid revision");
  const setup = "setup/index.html";
  const html = revision ? readFileSync(join(from, setup), "utf8") : "";
  if (revision && !html.includes("</head>")) throw new Error("Missing setup page head");
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
  if (revision) {
    writeFileSync(
      join(to, setup),
      html.replace("</head>", `<meta name="kbui-revision" content="${revision}"></head>`),
    );
  }
}

if (import.meta.main) {
  const root = resolve(import.meta.dir, "..");
  const dist = join(root, "apps/storybook/dist");
  const site = join(root, "deployment/site/public");
  if (process.argv[2] === "--preview") validate(join(dist, "storybook"), true);
  else if (process.argv[2] === "--production")
    checkProduction(join(root, "deployment/site/.cloudflare/output"), site);
  else if (process.argv[2]) throw new Error("Unknown staging option");
  else stageSite(dist, site, process.env.GITHUB_SHA);
}
