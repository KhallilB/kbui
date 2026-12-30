import { expect, test } from "bun:test";
import { existsSync, lstatSync, readFileSync, statSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const register = resolve(root, "docs/features.md");

test("feature register links resolve to files inside the repository", () => {
  expect(lstatSync(register).isFile()).toBe(true);
  const links = [...readFileSync(register, "utf8").matchAll(/\[[^\]]+\]\(([^)]+)\)/g)];
  let checked = 0;
  for (const [, raw] of links) {
    if (!raw || /^(https?:|mailto:|#)/.test(raw)) continue;
    const target = resolve(dirname(register), decodeURIComponent(raw.split("#")[0] ?? ""));
    const local = relative(root, target);
    expect(local.startsWith(".."), `Link escapes repository`).toBe(false);
    expect(existsSync(target), `Missing feature reference`).toBe(true);
    expect(statSync(target).isFile(), `Feature reference is not a file`).toBe(true);
    checked++;
  }
  expect(checked).toBeGreaterThan(0);
});

test("public Markdown links resolve within the tracked tree", () => {
  const files = Bun.spawnSync(["git", "ls-files", "-z"], { cwd: root });
  expect(files.exitCode).toBe(0);
  const paths = new Set(files.stdout.toString().split("\0").filter(Boolean));
  const missing: string[] = [];
  const pages = new Map<string, string>();
  const headings = new Map<string, Set<string>>();
  for (const path of paths) {
    if (!/\.mdx?$/i.test(path)) continue;
    expect(lstatSync(resolve(root, path)).isFile(), path).toBe(true);
    const page = readFileSync(resolve(root, path), "utf8").replace(/^```.*?^```/gms, "");
    pages.set(path, page);
    const ids = new Set<string>();
    for (const match of page.matchAll(/^#{1,6} (.+)$/gm)) {
      const slug = (match[1] ?? "")
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}_ -]/gu, "")
        .replaceAll(" ", "-");
      let id = slug;
      for (let i = 1; ids.has(id); i++) id = `${slug}-${i}`;
      ids.add(id);
    }
    headings.set(path, ids);
  }
  for (const [file, text] of pages) {
    const source =
      file === "templates/component/__Name__.md"
        ? "packages/react/docs/components/Example.md"
        : file;
    for (const [, raw, anchor] of text.matchAll(/\]\(([^\s)#?]*)(?:#([^\s)]+))?/g)) {
      if (raw === "" && anchor && !headings.get(file)?.has(decodeURIComponent(anchor)))
        missing.push(file);
      if (!raw || /^(?:[a-z]+:|\/)/i.test(raw)) continue;
      if (
        file.startsWith("apps/storybook/docs/") &&
        raw.startsWith("../") &&
        raw.endsWith("/") &&
        paths.has("apps/storybook/site/" + raw.slice(3) + "index.html")
      )
        continue;
      const target = relative(
        root,
        resolve(root, dirname(source), decodeURIComponent(raw)),
      ).replaceAll("\\", "/");
      if (anchor && headings.has(target) && !headings.get(target)?.has(decodeURIComponent(anchor)))
        missing.push(file);
      if (!paths.has(target) && ![...paths].some((path) => path.startsWith(target + "/")))
        missing.push(file);
    }
  }
  expect(missing).toEqual([]);
});
